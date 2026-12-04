import { clamp } from '../utils/math.js';

/**
 * Intelligent spatial & logical collision engine for HERBARIUM CARILLON.
 * Enforces polarity separation ("two identically charged nodes cannot touch
 * the same rail"), resolves live drag magnetic deflection barriers, tracks
 * affected sibling nodes for highlights, and guards against movement exploits.
 */
export class CollisionSystem {
  /**
   * @param {Object} deps
   * @param {import('../config/gameConfig.js').GAME_CONFIG} deps.config
   * @param {import('./EventBus.js').EventBus} deps.eventBus
   * @param {import('./RailNetworkManager.js').RailNetworkManager} deps.railManager
   */
  constructor({ config, eventBus, railManager }) {
    this.config = config;
    this.eventBus = eventBus;
    this.railManager = railManager;

    this.activeCollisions = []; // Live collisions detected during drag or hover
    this.flashCollisions = []; // Timed collision warnings on rejected placements
    this._flashTimer = 0;
    this._nodeHighlightMap = new Map(); // nodeId -> { role: 'source' | 'sibling', message: string }
    this._lastSig = '';
  }

  /**
   * Pure charge coexistence check matching conservatory harmonic physics.
   * @param {Object | null} nodeA
   * @param {Object | null} nodeB
   * @returns {boolean}
   */
  canCoexist(nodeA, nodeB) {
    if (!nodeA || !nodeB) return true;
    if (nodeA.chargeKey === 'harmonic' || nodeB.chargeKey === 'harmonic') return true;
    return nodeA.chargeKey !== nodeB.chargeKey;
  }

  /**
   * Project point (px, py) onto a quadratic Bezier rail spline to compute
   * accurate closest point, outward normal vector, and normalized parameter t.
   * @param {number} px
   * @param {number} py
   * @param {Object} rail
   * @param {number} [anchorY=360] Reference Y used to break dead-center ties stably
   * @returns {{ dist: number, closestX: number, closestY: number, normalX: number, normalY: number, t: number }}
   */
  projectPointToRail(px, py, rail, anchorY = 360) {
    const { start, control, end } = rail;
    const steps = 24;
    let bestDistSq = Infinity;
    let bestX = start.x;
    let bestY = start.y;
    let bestT = 0;
    let bestSegDx = end.x - start.x;
    let bestSegDy = end.y - start.y;

    let prevX = start.x;
    let prevY = start.y;

    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps;
      const inv = 1 - t;
      const curX = inv * inv * start.x + 2 * inv * t * control.x + t * t * end.x;
      const curY = inv * inv * start.y + 2 * inv * t * control.y + t * t * end.y;

      const vx = curX - prevX;
      const vy = curY - prevY;
      const lenSq = vx * vx + vy * vy;
      const segU = lenSq > 1e-6 ? clamp(((px - prevX) * vx + (py - prevY) * vy) / lenSq, 0, 1) : 0;

      const cx = prevX + vx * segU;
      const cy = prevY + vy * segU;
      const dx = px - cx;
      const dy = py - cy;
      const dSq = dx * dx + dy * dy;

      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestX = cx;
        bestY = cy;
        bestT = (i - 1 + segU) / steps;
        bestSegDx = vx;
        bestSegDy = vy;
      }

      prevX = curX;
      prevY = curY;
    }

    const dist = Math.sqrt(bestDistSq);
    let normalX = 0;
    let normalY = -1;

    if (dist > 1e-4) {
      normalX = (px - bestX) / dist;
      normalY = (py - bestY) / dist;
    } else {
      const segLen = Math.hypot(bestSegDx, bestSegDy) || 1;
      const perpX = -bestSegDy / segLen;
      const perpY = bestSegDx / segLen;
      const preferY = anchorY - bestY !== 0 ? anchorY - bestY : 360 - bestY;
      const sign = perpY * preferY >= 0 ? 1 : -1;
      normalX = perpX * sign;
      normalY = perpY * sign;
    }

    return {
      dist,
      closestX: bestX,
      closestY: bestY,
      normalX,
      normalY,
      t: bestT,
    };
  }

  /**
   * Collect all stationary nodes on `railId` whose non-harmonic polarity conflicts
   * with `candidateNode`, excluding any node that would be cleanly swapped away.
   * @param {Object} candidateNode
   * @param {string} railId
   * @param {Array<Object>} slots
   * @param {Array<Object>} nodes
   * @param {Object | null} [swappedOutNode=null]
   * @returns {Array<Object>}
   */
  getConflictingSiblingsOnRail(candidateNode, railId, slots, nodes, swappedOutNode = null) {
    if (!candidateNode || !railId || candidateNode.chargeKey === 'harmonic') {
      return [];
    }

    const result = [];
    for (const slot of slots) {
      if (slot.railId !== railId || !slot.occupantId) continue;
      if (slot.occupantId === candidateNode.id) continue;
      const occupant = nodes.find((n) => n.id === slot.occupantId);
      if (!occupant || occupant === swappedOutNode) continue;
      if (!this.canCoexist(candidateNode, occupant)) {
        result.push(occupant);
      }
    }
    return result;
  }

  /**
   * Evaluate whether placing or dragging `node` onto logical coordinates (lx, ly)
   * causes a spatial rail-touch collision or slot polarity conflict.
   * Allows valid arrangements including valid cross-rail swaps (even same-polarity swaps
   * where the swapped node vacates the target rail cleanly).
   * @param {Object} node
   * @param {number} lx
   * @param {number} ly
   * @param {Array<Object>} slots
   * @param {Array<Object>} nodes
   * @param {Object | null} [nearestSlot=null]
   * @returns {{ validSlotMove: boolean, collisions: Array<Object>, conflictingRails: Array<Object> }}
   */
  inspectPointConflicts(node, lx, ly, slots, nodes, nearestSlot = null) {
    if (!node || !Number.isFinite(lx) || !Number.isFinite(ly)) {
      return { validSlotMove: false, collisions: [], conflictingRails: [] };
    }

    const originSlot = slots.find((s) => s.index === node.slotIndex) || null;
    const swapCandidate =
      nearestSlot && nearestSlot.occupantId && nearestSlot.occupantId !== node.id
        ? nodes.find((n) => n.id === nearestSlot.occupantId) || null
        : null;

    let validSlotMove = false;
    let slotMoveCheck = { valid: false };
    if (nearestSlot && !nearestSlot.sealed) {
      if (nearestSlot.index === node.slotIndex) {
        validSlotMove = true;
        slotMoveCheck = { valid: true };
      } else {
        slotMoveCheck = this.railManager.validateMoveAlignment(
          node,
          nearestSlot,
          originSlot,
          swapCandidate,
          slots,
          nodes
        );
        validSlotMove = Boolean(slotMoveCheck.valid);
      }
    }

    const contactRadius = this.config.COLLISION?.railContactRadius ?? 56;
    const collisions = [];
    const conflictingRails = [];
    const seenRailIds = new Set();

    // 1. If targeting an invalid slot on the destination or origin rail (reverse swap exploit)
    if (nearestSlot && !nearestSlot.sealed && !validSlotMove && slotMoveCheck.conflictRail) {
      const cRail = slotMoveCheck.conflictRail;
      const isOriginConflict = originSlot && cRail.id === originSlot.railId && cRail.id !== nearestSlot.railId;
      const offender = isOriginConflict && swapCandidate ? swapCandidate : node;
      const exclude = isOriginConflict ? node : swapCandidate;
      const affected = this.getConflictingSiblingsOnRail(offender, cRail.id, slots, nodes, exclude);
      const proj = this.projectPointToRail(lx, ly, cRail, node.anchorY);

      if (affected.length > 0) {
        seenRailIds.add(cRail.id);
        const collision = this._buildCollisionRecord({
          type: 'slot-polarity-conflict',
          rail: cRail,
          sourceNode: offender,
          affectedNodes: affected,
          proj,
          isCrossRailSwap: Boolean(isOriginConflict),
        });
        collisions.push(collision);
        conflictingRails.push({ rail: cRail, proj, siblings: affected, collision });
      }
    }

    // 2. Geometric spatial check against every rail body ("cannot touch the same rail")
    if (node.chargeKey !== 'harmonic') {
      for (const rail of this.railManager.rails) {
        if (seenRailIds.has(rail.id)) continue;

        // If node is snapping validly onto a slot of this exact rail (e.g. valid + <-> + swap), allow cleanly
        if (validSlotMove && nearestSlot && nearestSlot.railId === rail.id) {
          continue;
        }

        const swappedOnThisRail =
          nearestSlot && nearestSlot.railId === rail.id && swapCandidate ? swapCandidate : null;
        const siblings = this.getConflictingSiblingsOnRail(
          node,
          rail.id,
          slots,
          nodes,
          swappedOnThisRail
        );
        if (siblings.length === 0) continue;

        const proj = this.projectPointToRail(lx, ly, rail, node.anchorY);
        if (proj.dist < contactRadius) {
          seenRailIds.add(rail.id);
          const collision = this._buildCollisionRecord({
            type: 'rail-touch-conflict',
            rail,
            sourceNode: node,
            affectedNodes: siblings,
            proj,
            isCrossRailSwap: false,
          });
          collisions.push(collision);
          conflictingRails.push({ rail, proj, siblings, collision });
        }
      }
    }

    return { validSlotMove, collisions, conflictingRails };
  }

  /**
   * Resolve live drag coordinates inside conservatory bounds while enforcing physical
   * rail repulsion barriers around any rail holding an identical non-harmonic charge.
   * Prevents visually resting or sliding an identically charged node onto a forbidden rail.
   * @param {Object} node
   * @param {number} rawX
   * @param {number} rawY
   * @param {Array<Object>} slots
   * @param {Array<Object>} nodes
   * @param {Function} findNearestSlotFn
   * @returns {{ x: number, y: number, deflected: boolean, collisions: Array<Object>, nearestSlot: Object | null }}
   */
  resolveDragPosition(node, rawX, rawY, slots, nodes, findNearestSlotFn) {
    const b = this.config.CARILLON.bounds;
    let x = clamp(rawX, b.minX, b.maxX);
    let y = clamp(rawY, b.minY, b.maxY);

    const nearestSlot = typeof findNearestSlotFn === 'function' ? findNearestSlotFn(x, y) : null;
    const inspection = this.inspectPointConflicts(node, x, y, slots, nodes, nearestSlot);
    let deflected = false;

    if (inspection.conflictingRails.length > 0) {
      const repulsionRadius = this.config.COLLISION?.railRepulsionRadius ?? 62;
      for (const entry of inspection.conflictingRails) {
        // Re-project resolved (x, y) so chained rails never push back into another conflicting rail
        const liveProj = this.projectPointToRail(x, y, entry.rail, node.anchorY);
        if (liveProj.dist < repulsionRadius) {
          x = clamp(liveProj.closestX + liveProj.normalX * repulsionRadius, b.minX, b.maxX);
          y = clamp(liveProj.closestY + liveProj.normalY * repulsionRadius, b.minY, b.maxY);
          entry.proj = liveProj;
          if (entry.collision) {
            entry.collision.contactX = liveProj.closestX;
            entry.collision.contactY = liveProj.closestY;
            entry.collision.normalX = liveProj.normalX;
            entry.collision.normalY = liveProj.normalY;
            entry.collision.barrierT = liveProj.t;
          }
          deflected = true;
        }
      }
    }

    this.setActiveCollisions(inspection.collisions);
    return {
      x,
      y,
      deflected,
      collisions: inspection.collisions,
      nearestSlot,
      validSlotMove: inspection.validSlotMove,
    };
  }

  /**
   * Update live hover/drag collisions and emit transition event when status changes.
   * @param {Array<Object>} collisions
   */
  setActiveCollisions(collisions) {
    this.activeCollisions = Array.isArray(collisions) ? collisions : [];
    this._rebuildHighlightMap();

    const sig = this.activeCollisions
      .map((c) => `${c.type}:${c.rail?.id}:${c.sourceNode?.id}:${c.affectedNodes.map((n) => n.id).join(',')}`)
      .join('|');

    if (sig !== this._lastCollisionSig) {
      this._lastCollisionSig = sig;
      if (this.activeCollisions.length > 0) {
        this.eventBus.emit('collision:detected', {
          live: true,
          collisions: this.activeCollisions,
          primary: this.activeCollisions[0],
        });
      } else {
        this.eventBus.emit('collision:clear');
      }
    }
  }

  /**
   * Clear live hover/drag collision states cleanly.
   */
  clearActiveCollisions() {
    this.setActiveCollisions([]);
  }

  /**
   * Trigger a timed visual collision barrier burst when a placement/step/drop is blocked.
   * @param {Object} details
   * @param {Object} details.node
   * @param {Array<Object>} details.affectedNodes
   * @param {Object | null} details.rail
   * @param {number} [details.x]
   * @param {number} [details.y]
   * @param {string} [details.message]
   */
  triggerCollision({ node, affectedNodes = [], rail = null, x, y, message = '' }) {
    if (!node) return;
    const contactX = Number.isFinite(x) ? x : node.x;
    const contactY = Number.isFinite(y) ? y : node.y;
    const proj = rail
      ? this.projectPointToRail(contactX, contactY, rail, node.anchorY)
      : { closestX: contactX, closestY: contactY, normalX: 0, normalY: -1, t: 0.5, dist: 0 };

    const record = this._buildCollisionRecord({
      type: 'rejected-placement',
      rail,
      sourceNode: node,
      affectedNodes,
      proj,
      overrideMessage: message,
    });

    this.flashCollisions = [record];
    this._flashTimer = this.config.COLLISION?.warningHoldSec ?? 1.5;
    this._rebuildHighlightMap();

    this.eventBus.emit('collision:detected', {
      live: false,
      collisions: this.flashCollisions,
      primary: record,
    });
  }

  /**
   * Check whether a specific node is currently highlighted as colliding or affected.
   * @param {string} nodeId
   * @returns {{ role: 'source' | 'sibling', message: string } | null}
   */
  getNodeConflictState(nodeId) {
    return this._nodeHighlightMap.get(nodeId) || null;
  }

  /**
   * Verify zero invariant violations or collision exploits exist on the board.
   * Ensures unique slot assignments, zero sealed occupants, and zero identical non-harmonic rail charges.
   * @param {Array<Object>} slots
   * @param {Array<Object>} nodes
   * @returns {{ intact: boolean, issues: Array<string> }}
   */
  auditBoardIntegrity(slots, nodes) {
    const issues = [];
    const seenNodeIds = new Set();
    const seenSlotIndices = new Set();

    for (const node of nodes) {
      if (seenNodeIds.has(node.id)) {
        issues.push(`Duplicate node id "${node.id}"`);
      }
      seenNodeIds.add(node.id);

      if (seenSlotIndices.has(node.slotIndex)) {
        issues.push(`Multiple nodes share slot index ${node.slotIndex}`);
      }
      seenSlotIndices.add(node.slotIndex);

      const slot = slots.find((s) => s.index === node.slotIndex);
      if (!slot) {
        issues.push(`Node ${node.id} references missing slot ${node.slotIndex}`);
      } else if (slot.sealed) {
        issues.push(`Node ${node.id} illegally occupies sealed slot ${slot.label}`);
      } else if (slot.occupantId !== node.id) {
        issues.push(`Slot ${slot.label} occupant mismatch (${slot.occupantId} !== ${node.id})`);
      }
    }

    for (const slot of slots) {
      if (slot.sealed && slot.occupantId) {
        issues.push(`Sealed slot ${slot.label} holds occupant ${slot.occupantId}`);
      }
    }

    for (const rail of this.railManager.rails) {
      const occupants = slots
        .filter((s) => s.railId === rail.id && s.occupantId)
        .map((s) => nodes.find((n) => n.id === s.occupantId))
        .filter(Boolean);
      const evalRes = this.railManager.evaluateCharges(occupants);
      if (!evalRes.valid) {
        issues.push(`Rail polarity exploit on ${rail.id}: duplicate ${evalRes.conflictCharge}`);
      }
    }

    return { intact: issues.length === 0, issues };
  }

  /**
   * Advance timed collision flash decay.
   * @param {number} dt
   */
  update(dt) {
    if (this._flashTimer > 0) {
      this._flashTimer = Math.max(0, this._flashTimer - dt);
      if (this._flashTimer === 0) {
        this.flashCollisions = [];
        this._rebuildHighlightMap();
      }
    }
  }

  /**
   * Reset all collision state (e.g. on wing load or menu exit).
   */
  reset() {
    this.activeCollisions = [];
    this.flashCollisions = [];
    this._flashTimer = 0;
    this._lastCollisionSig = '';
    this._nodeHighlightMap.clear();
  }

  _buildCollisionRecord({
    type,
    rail,
    sourceNode,
    affectedNodes,
    proj,
    isCrossRailSwap = false,
    overrideMessage = '',
  }) {
    const chargeMeta = this.config.FLOWERS.charges[sourceNode.chargeKey];
    const siblingNames = affectedNodes.map((n) => n.species.name).join(' & ');
    const defaultMsg = isCrossRailSwap
      ? `Blocked Swap · ${siblingNames} would share ${chargeMeta?.label || sourceNode.chargeKey} on ${rail?.name || 'rail'}`
      : `Blocked · ${siblingNames || 'Sibling'} already holds ${chargeMeta?.shortLabel || ''} (${chargeMeta?.symbol || '!'}) on ${rail?.name || 'this rail'}`;

    return {
      type,
      rail,
      sourceNode,
      affectedNodes,
      contactX: proj.closestX,
      contactY: proj.closestY,
      normalX: proj.normalX,
      normalY: proj.normalY,
      barrierT: proj.t,
      chargeKey: sourceNode.chargeKey,
      message: overrideMessage || defaultMsg,
    };
  }

  _rebuildHighlightMap() {
    this._nodeHighlightMap.clear();
    const combined = [...this.activeCollisions, ...this.flashCollisions];
    for (const c of combined) {
      if (c.sourceNode) {
        this._nodeHighlightMap.set(c.sourceNode.id, {
          role: 'source',
          message: c.message,
        });
      }
      for (const sib of c.affectedNodes || []) {
        this._nodeHighlightMap.set(sib.id, {
          role: 'sibling',
          message: c.message,
        });
      }
    }
  }
}
