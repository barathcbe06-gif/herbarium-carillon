import { FlowerNode, FLOWER_STATES } from '../entities/FlowerNode.js';
import { clamp } from '../utils/math.js';

/**
 * Manages movable musical Carillon flower nodes, conservatory anchor sockets,
 * position validation, smooth moves & swaps, and candidate socket previews.
 */
export class CarillonNodeManager {
  /**
   * @param {Object} deps
   * @param {import('../config/gameConfig.js').GAME_CONFIG} deps.config
   * @param {import('./EventBus.js').EventBus} deps.eventBus
   * @param {import('../render/ParticleSystem.js').ParticleSystem} deps.particleSystem
   */
  constructor({ config, eventBus, particleSystem }) {
    this.config = config;
    this.eventBus = eventBus;
    this.particleSystem = particleSystem;

    this.slots = [];
    /** @type {Array<FlowerNode>} */
    this.nodes = [];
    this.hoveredSlot = null;
    this.previewStatus = null; // { slot, valid }

    this._initConstellation();
  }

  /**
   * Build anchor sockets and initial Carillon nodes from config.CARILLON.slots.
   */
  _initConstellation() {
    this.slots = this.config.CARILLON.slots.map((slotCfg) => ({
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
        radius: 50,
        charge: slot.initialCharge || undefined,
        initialState: FLOWER_STATES.BUD,
        config: this.config,
      });
      nodeCounter += 1;
      slot.occupantId = node.id;
      this.nodes.push(node);
    }
  }

  /**
   * Reset all nodes cleanly to their starting anchor sockets.
   */
  resetPlacements() {
    for (const slot of this.slots) {
      slot.occupantId = null;
      slot.flashLevel = 0;
    }

    let nodeIdx = 0;
    for (const slot of this.slots) {
      if (!slot.initialSpecies) continue;
      const node = this.nodes[nodeIdx];
      if (node) {
        slot.occupantId = node.id;
        node.moveTo(slot.x, slot.y, slot.index);
        node.x = slot.x;
        node.y = slot.y;
        node.isMoving = false;
      }
      nodeIdx += 1;
    }
    this.previewStatus = null;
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
   * Validate placing/dropping a FlowerNode at logical coordinates (lx, ly).
   * @param {FlowerNode} node
   * @param {number} lx
   * @param {number} ly
   * @returns {{ valid: boolean, action: string, reason: string, targetSlot: Object | null, swapNode: FlowerNode | null, message: string }}
   */
  validatePlacement(node, lx, ly) {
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

    const occupant = this.getNodeInSlot(targetSlot);
    if (occupant && occupant !== node) {
      return {
        valid: true,
        action: 'swap',
        reason: 'valid-swap',
        targetSlot,
        swapNode: occupant,
        message: `Swapped ${node.species.name} ↔ ${occupant.species.name}`,
      };
    }

    return {
      valid: true,
      action: 'move',
      reason: 'valid-empty',
      targetSlot,
      swapNode: null,
      message: `Moved ${node.species.name} → ${targetSlot.label}`,
    };
  }

  /**
   * Update live socket preview while dragging or hovering with a selected node.
   * @param {FlowerNode | null} activeNode
   * @param {number} lx
   * @param {number} ly
   */
  updatePreview(activeNode, lx, ly) {
    const nearest = this.findNearestSlot(lx, ly);
    this.hoveredSlot = nearest;

    if (!activeNode || !nearest) {
      this.previewStatus = null;
      return null;
    }

    const valid = !nearest.sealed;
    this.previewStatus = { slot: nearest, valid };
    return this.previewStatus;
  }

  /**
   * Clear any active drag/hover socket preview.
   */
  clearPreview() {
    this.hoveredSlot = null;
    this.previewStatus = null;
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

    this._commitSlotMove(node, check.targetSlot, check.swapNode);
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
   * Commit slot occupancy swap/move and fire celebratory botanical reactions.
   */
  _commitSlotMove(node, targetSlot, swapNode) {
    const originSlot = this.slots.find((s) => s.index === node.slotIndex);

    if (swapNode && originSlot) {
      originSlot.occupantId = swapNode.id;
      targetSlot.occupantId = node.id;
      swapNode.moveTo(originSlot.x, originSlot.y, originSlot.index);
      swapNode.triggerValidFeedback();
      originSlot.flashLevel = 1;
      originSlot.flashTone = 'valid';
    } else {
      if (originSlot) originSlot.occupantId = null;
      targetSlot.occupantId = node.id;
    }

    node.moveTo(targetSlot.x, targetSlot.y, targetSlot.index);
    node.triggerValidFeedback();
    targetSlot.flashLevel = 1;
    targetSlot.flashTone = 'valid';

    this.particleSystem.burst(targetSlot.x, targetSlot.y, 18, 'spark', {
      colors: [node.species.glowKey, 'gold'],
    });
  }
}
