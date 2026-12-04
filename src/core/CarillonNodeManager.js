import { FlowerNode, FLOWER_STATES } from '../entities/FlowerNode.js';
import { clamp } from '../utils/math.js';

/**
 * Manages movable musical Carillon flower nodes, conservatory anchor sockets,
 * position & rail-polarity validation, smooth moves & swaps, and candidate previews.
 */
export class CarillonNodeManager {
  /**
   * @param {Object} deps
   * @param {import('../config/gameConfig.js').GAME_CONFIG} deps.config
   * @param {import('./EventBus.js').EventBus} deps.eventBus
   * @param {import('../render/ParticleSystem.js').ParticleSystem} deps.particleSystem
   * @param {import('./RailNetworkManager.js').RailNetworkManager} [deps.railManager]
   * @param {import('./ChargeResonanceSystem.js').ChargeResonanceSystem} [deps.chargeSystem]
   * @param {import('./CollisionSystem.js').CollisionSystem} [deps.collisionSystem]
   */
  constructor({ config, eventBus, particleSystem, railManager = null, chargeSystem = null, collisionSystem = null }) {
    this.config = config;
    this.eventBus = eventBus;
    this.particleSystem = particleSystem;
    this.railManager = railManager;
    this.chargeSystem = chargeSystem;
    this.collisionSystem = collisionSystem;

    this.activeWingId = config.LEVELS[0].id;
    this.slots = [];
    /** @type {Array<FlowerNode>} */
    this.nodes = [];
    this.hoveredSlot = null;
    this.previewStatus = null; // { slot, valid }

    this.loadWing(this.activeWingId);
  }

  /**
   * Build anchor sockets and Carillon nodes for a specific conservatory wing.
   * @param {string} wingId
   */
  loadWing(wingId) {
    this.activeWingId = wingId;
    const wings = this.config.CARILLON?.wings || {};
    const wingCfg = wings[wingId];
    const slotConfigs = wingCfg?.slots || this.config.CARILLON.slots;

    this.slots = slotConfigs.map((slotCfg) => ({
      ...slotCfg,
      occupantId: null,
      flashLevel: 0,
      flashTone: 'valid',
    }));

    this.nodes = [];
    let nodeCounter = 1;

    for (const slot of this.slots) {
      if (!slot.initialSpecies) continue;
      const node = new FlowerNode({
        id: `carillon-node-${nodeCounter}`,
        speciesId: slot.initialSpecies,
        x: slot.x,
        y: slot.y,
        slotIndex: slot.index,
        radius: 48,
        charge: slot.initialCharge || undefined,
        initialState: FLOWER_STATES.BUD,
        config: this.config,
      });
      nodeCounter += 1;
      slot.occupantId = node.id;
      this.nodes.push(node);
    }

    this.previewStatus = null;
    this.hoveredSlot = null;

    if (this.collisionSystem) {
      this.collisionSystem.reset();
    }
    if (this.railManager) {
      this.railManager.loadWing(wingId);
      this.railManager.evaluateAllRails(this.slots, this.nodes);
    }
    if (this.chargeSystem) {
      this.chargeSystem.evaluate(this.slots, this.nodes);
    }
    this.eventBus.emit('carillon:wing-loaded', { wingId, nodes: this.nodes });
  }

  /**
   * Reset all nodes cleanly to the active wing's starting anchor sockets.
   */
  resetPlacements() {
    this.loadWing(this.activeWingId);
  }

  /**
   * Clamp coordinates inside safe conservatory playfield boundaries.
   * @param {number} lx
   * @param {number} ly
   * @returns {{ x: number, y: number, inBounds: boolean }}
   */
  clampToBounds(lx, ly) {
    const b = this.config.CARILLON.bounds;
    const x = clamp(lx, b.minX, b.maxX);
    const y = clamp(ly, b.minY, b.maxY);
    return { x, y, inBounds: x === lx && y === ly };
  }

  /**
   * Find the nearest anchor socket within maxRadius of (lx, ly).
   * @param {number} lx
   * @param {number} ly
   * @param {number} [maxRadius=this.config.CARILLON.snapRadius]
   * @returns {Object | null}
   */
  findNearestSlot(lx, ly, maxRadius = this.config.CARILLON.snapRadius) {
    let best = null;
    let bestDistSq = maxRadius * maxRadius;

    for (const slot of this.slots) {
      const dx = lx - slot.x;
      const dy = ly - slot.y;
      const dSq = dx * dx + dy * dy;
      if (dSq <= bestDistSq) {
        bestDistSq = dSq;
        best = slot;
      }
    }
    return best;
  }

  /**
   * Return the FlowerNode currently anchored in a given slot, if any.
   * @param {Object} slot
   * @returns {FlowerNode | null}
   */
  getNodeInSlot(slot) {
    if (!slot || !slot.occupantId) return null;
    return this.nodes.find((n) => n.id === slot.occupantId) || null;
  }

  /**
   * Validate placing/dropping a FlowerNode at logical coordinates (lx, ly),
   * verifying bounds, anchor proximity, seal state, and split-lane charge polarity.
   * @param {FlowerNode} node
   * @param {number} lx
   * @param {number} ly
   * @returns {{ valid: boolean, action: string, reason: string, targetSlot: Object | null, swapNode: FlowerNode | null, message: string }}
   */
  validatePlacement(node, lx, ly) {
    if (!node || !this.nodes.includes(node) || !Number.isFinite(lx) || !Number.isFinite(ly)) {
      return {
        valid: false,
        action: 'reject',
        reason: 'invalid-target',
        targetSlot: null,
        swapNode: null,
        message: 'Invalid node placement coordinates',
      };
    }

    const b = this.config.CARILLON.bounds;
    if (lx < b.minX || lx > b.maxX || ly < b.minY || ly > b.maxY) {
      return {
        valid: false,
        action: 'reject',
        reason: 'out-of-bounds',
        targetSlot: null,
        swapNode: null,
        message: 'Outside Conservatory Mounts · Node Returned',
      };
    }

    const targetSlot = this.findNearestSlot(lx, ly);
    if (!targetSlot) {
      if (this.collisionSystem) {
        const spatial = this.collisionSystem.inspectPointConflicts(node, lx, ly, this.slots, this.nodes, null);
        if (spatial.collisions.length > 0) {
          const hit = spatial.collisions[0];
          return {
            valid: false,
            action: 'reject',
            reason: 'rail-charge-collision',
            targetSlot: null,
            swapNode: null,
            collision: hit,
            message: hit.message,
          };
        }
      }
      return {
        valid: false,
        action: 'reject',
        reason: 'no-anchor-nearby',
        targetSlot: null,
        swapNode: null,
        message: 'Release onto a luminous Mount Socket',
      };
    }

    if (targetSlot.sealed) {
      return {
        valid: false,
        action: 'reject',
        reason: 'sealed-anchor',
        targetSlot,
        swapNode: null,
        message: `${targetSlot.label} is Sealed · Choose an Open Mount`,
      };
    }

    if (targetSlot.index === node.slotIndex) {
      return {
        valid: true,
        action: 'reseat',
        reason: 'same-slot',
        targetSlot,
        swapNode: null,
        message: '',
      };
    }

    const originSlot = this.slots.find((s) => s.index === node.slotIndex) || null;
    const occupant = this.getNodeInSlot(targetSlot);
    const swapNode = occupant && occupant !== node ? occupant : null;

    // Validate split-lane rail charge alignment before allowing snap or swap
    if (this.railManager) {
      const railCheck = this.railManager.validateMoveAlignment(
        node,
        targetSlot,
        originSlot,
        swapNode,
        this.slots,
        this.nodes
      );
      if (!railCheck.valid) {
        const spatial = this.collisionSystem
          ? this.collisionSystem.inspectPointConflicts(node, lx, ly, this.slots, this.nodes, targetSlot)
          : null;
        const primaryCollision = spatial?.collisions?.[0] || null;
        return {
          valid: false,
          action: 'reject',
          reason: railCheck.reason,
          targetSlot,
          swapNode,
          collision: primaryCollision,
          message: primaryCollision?.message || railCheck.message,
        };
      }
    }

    if (swapNode) {
      return {
        valid: true,
        action: 'swap',
        reason: 'valid-swap',
        targetSlot,
        swapNode,
        message: `Swapped ${node.species.name} ↔ ${swapNode.species.name}`,
      };
    }

    const rail = this.railManager?.getRailById(targetSlot.railId);
    const railSuffix = rail ? ` (${rail.name})` : '';
    return {
      valid: true,
      action: 'move',
      reason: 'valid-empty',
      targetSlot,
      swapNode: null,
      message: `Snapped ${node.species.name} → ${targetSlot.label}${railSuffix}`,
    };
  }

  /**
   * Update live socket & rail preview while dragging or hovering with a selected node.
   * @param {FlowerNode | null} activeNode
   * @param {number} lx
   * @param {number} ly
   */
  updatePreview(activeNode, lx, ly) {
    const nearest = this.findNearestSlot(lx, ly);
    this.hoveredSlot = nearest;

    if (!activeNode) {
      this.previewStatus = null;
      if (this.railManager) this.railManager.clearPreview();
      if (this.collisionSystem) this.collisionSystem.clearActiveCollisions();
      if (this.chargeSystem) this.chargeSystem.evaluate(this.slots, this.nodes, null);
      return null;
    }

    if (!nearest) {
      this.previewStatus = null;
      if (this.collisionSystem) {
        const spatial = this.collisionSystem.inspectPointConflicts(
          activeNode,
          lx,
          ly,
          this.slots,
          this.nodes,
          null
        );
        this.collisionSystem.setActiveCollisions(spatial.collisions);
        const hitRailId = spatial.collisions[0]?.rail?.id || null;
        if (this.railManager) {
          this.railManager.setPreview(hitRailId, spatial.collisions.length === 0);
        }
      } else if (this.railManager) {
        this.railManager.clearPreview();
      }
      if (this.chargeSystem) {
        this.chargeSystem.evaluate(this.slots, this.nodes, { activeNode, targetSlot: null });
      }
      return null;
    }

    const check = this.validatePlacement(activeNode, nearest.x, nearest.y);
    this.previewStatus = { slot: nearest, valid: check.valid };
    if (this.railManager) {
      this.railManager.setPreview(nearest.railId || null, check.valid);
    }
    if (this.collisionSystem) {
      const spatial = this.collisionSystem.inspectPointConflicts(
        activeNode,
        lx,
        ly,
        this.slots,
        this.nodes,
        nearest
      );
      this.collisionSystem.setActiveCollisions(spatial.collisions);
    }
    if (this.chargeSystem) {
      this.chargeSystem.evaluate(this.slots, this.nodes, {
        activeNode,
        targetSlot: nearest,
      });
    }
    return this.previewStatus;
  }

  /**
   * Clear any active drag/hover socket and rail preview.
   */
  clearPreview() {
    this.hoveredSlot = null;
    this.previewStatus = null;
    if (this.railManager) {
      this.railManager.clearPreview();
    }
    if (this.collisionSystem) {
      this.collisionSystem.clearActiveCollisions();
    }
    if (this.chargeSystem) {
      this.chargeSystem.evaluate(this.slots, this.nodes, null);
    }
  }

  /**
   * Resolve safe live drag position through bounds + intelligent rail repulsion barriers.
   * @param {FlowerNode} node
   * @param {number} rawX
   * @param {number} rawY
   */
  resolveDragCoordinates(node, rawX, rawY) {
    if (!this.collisionSystem) {
      return this.clampToBounds(rawX, rawY);
    }
    return this.collisionSystem.resolveDragPosition(
      node,
      rawX,
      rawY,
      this.slots,
      this.nodes,
      (x, y) => this.findNearestSlot(x, y)
    );
  }

  /**
   * Attempt to place or swap `node` at logical target coordinates (lx, ly).
   * Automatically snaps back on invalid drops with clear dissonance feedback.
   * @param {FlowerNode} node
   * @param {number} lx
   * @param {number} ly
   */
  attemptMoveToPoint(node, lx, ly) {
    const check = this.validatePlacement(node, lx, ly);
    this.clearPreview();

    if (!check.valid) {
      node.snapBackToAnchor();
      node.triggerInvalidFeedback();
      if (check.targetSlot) {
        check.targetSlot.flashLevel = 1;
        check.targetSlot.flashTone = 'invalid';
      }
      const isPolarityCollision =
        check.reason === 'identical-charge-conflict' || check.reason === 'rail-charge-collision';

      if (isPolarityCollision) {
        const rail = check.collision?.rail || (check.targetSlot ? this.railManager?.getRailById(check.targetSlot.railId) : null);
        const affected =
          check.collision?.affectedNodes ||
          (this.chargeSystem && check.targetSlot
            ? this.chargeSystem.findConflictingSiblings(node, check.targetSlot.railId, this.slots, this.nodes)
            : []);

        for (const sib of affected) {
          sib.triggerInvalidFeedback();
        }
        if (this.collisionSystem) {
          this.collisionSystem.triggerCollision({
            node: check.collision?.sourceNode || node,
            affectedNodes: affected,
            rail,
            x: lx,
            y: ly,
            message: check.message,
          });
        }
        if (this.chargeSystem) {
          this.chargeSystem.triggerWarning({
            node: check.collision?.sourceNode || node,
            conflictingNodes: affected,
            rail,
            chargeKey: (check.collision?.sourceNode || node).chargeKey,
            message: check.message,
          });
        }
      }
      this.particleSystem.burst(node.x, node.y, 14, 'spark', {
        colors: ['crimson', 'amber'],
        minSpeed: 35,
        maxSpeed: 95,
      });
      this.eventBus.emit('carillon:move-rejected', { node, check });
      return check;
    }

    if (check.action === 'reseat') {
      node.snapBackToAnchor();
      return check;
    }

    const committed = this._commitSlotMove(node, check.targetSlot, check.swapNode);
    if (!committed) {
      node.snapBackToAnchor();
      node.triggerInvalidFeedback();
      const reject = {
        valid: false,
        action: 'reject',
        reason: 'integrity-guard',
        targetSlot: check.targetSlot,
        swapNode: null,
        message: 'Board collision guard prevented invalid state',
      };
      this.eventBus.emit('carillon:move-rejected', { node, check: reject });
      return reject;
    }
    this.eventBus.emit('carillon:node-moved', {
      node,
      targetSlot: check.targetSlot,
      swapNode: check.swapNode,
      action: check.action,
    });
    return check;
  }

  /**
   * Move or swap `node` cleanly to the adjacent unlocked mount (+1 or -1) via keyboard.
   * @param {FlowerNode} node
   * @param {number} dir
   */
  moveByStep(node, dir) {
    const unlocked = this.slots.filter((s) => !s.sealed);
    if (unlocked.length < 2) {
      return { valid: false, action: 'reject', message: 'No other mounts available' };
    }
    const curPos = unlocked.findIndex((s) => s.index === node.slotIndex);
    const nextPos = (curPos + (dir >= 0 ? 1 : -1) + unlocked.length) % unlocked.length;
    const targetSlot = unlocked[nextPos];
    return this.attemptMoveToPoint(node, targetSlot.x, targetSlot.y);
  }

  /**
   * Advance socket highlight flashes and node animations.
   * @param {number} dt
   * @param {number} elapsed
   */
  update(dt, elapsed) {
    for (const slot of this.slots) {
      if (slot.flashLevel > 0) {
        slot.flashLevel = Math.max(0, slot.flashLevel - dt * 2.2);
      }
    }
    for (const node of this.nodes) {
      node.update(dt, elapsed);
    }
  }

  /**
   * Commit slot occupancy swap/move, refresh rail alignment, and fire particles.
   */
  _commitSlotMove(node, targetSlot, swapNode) {
    const originSlot = this.slots.find((s) => s.index === node.slotIndex);
    const prevNodeSlotIdx = node.slotIndex;
    const prevNodeAnchor = { x: node.anchorX, y: node.anchorY };
    const prevOriginOccupant = originSlot ? originSlot.occupantId : null;
    const prevTargetOccupant = targetSlot.occupantId;

    if (swapNode && originSlot) {
      originSlot.occupantId = swapNode.id;
      targetSlot.occupantId = node.id;
      swapNode.moveTo(originSlot.x, originSlot.y, originSlot.index);
      node.moveTo(targetSlot.x, targetSlot.y, targetSlot.index);
    } else {
      if (originSlot) originSlot.occupantId = null;
      targetSlot.occupantId = node.id;
      node.moveTo(targetSlot.x, targetSlot.y, targetSlot.index);
    }

    if (this.collisionSystem) {
      const audit = this.collisionSystem.auditBoardIntegrity(this.slots, this.nodes);
      if (!audit.intact) {
        if (originSlot) originSlot.occupantId = prevOriginOccupant;
        targetSlot.occupantId = prevTargetOccupant;
        node.moveTo(prevNodeAnchor.x, prevNodeAnchor.y, prevNodeSlotIdx);
        if (swapNode) {
          swapNode.moveTo(targetSlot.x, targetSlot.y, targetSlot.index);
        }
        return false;
      }
    }

    if (swapNode && originSlot) {
      swapNode.triggerValidFeedback();
      originSlot.flashLevel = 1;
      originSlot.flashTone = 'valid';
    }
    node.triggerValidFeedback();
    targetSlot.flashLevel = 1;
    targetSlot.flashTone = 'valid';

    this.particleSystem.burst(targetSlot.x, targetSlot.y, 18, 'spark', {
      colors: [node.species.glowKey, 'gold'],
    });

    if (this.railManager) {
      this.railManager.evaluateAllRails(this.slots, this.nodes);
    }
    if (this.chargeSystem) {
      this.chargeSystem.clearWarning();
      this.chargeSystem.evaluate(this.slots, this.nodes, null);
    }
    if (this.collisionSystem) {
      this.collisionSystem.flashCollisions = [];
    }
    return true;
  }
}
