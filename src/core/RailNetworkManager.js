import { clamp, lerp } from '../utils/math.js';

/**
 * Manages the multi-rail split-lane botanical circuit topology, polarity
 * alignment evaluation, live rail highlights, and placement validation.
 */
export class RailNetworkManager {
  /**
   * @param {Object} deps
   * @param {import('../config/gameConfig.js').GAME_CONFIG} deps.config
   * @param {import('./EventBus.js').EventBus} deps.eventBus
   */
  constructor({ config, eventBus }) {
    this.config = config;
    this.eventBus = eventBus;

    this.activeWingId = config.LEVELS[0].id;
    this.junction = null;
    this.rails = [];
    this.calmMotion = false;
    this._preview = null; // { railId, valid }
    this._lastSignature = '';

    this.loadWing(this.activeWingId);
  }

  /**
   * Load split-lane rail topology for a given conservatory wing ('wing-1' | 'wing-2').
   * @param {string} wingId
   */
  loadWing(wingId) {
    const wings = this.config.CARILLON?.wings || {};
    const def = wings[wingId] || wings['wing-1'];
    this.activeWingId = wingId;
    this.junction = def?.junction ? { ...def.junction } : null;

    this.rails = (def?.rails || []).map((railCfg) => ({
      ...railCfg,
      status: 'empty', // 'empty' | 'active' | 'aligned' | 'conflict'
      occupants: [],
      highlightLevel: 0,
      harmonyLevel: 0,
      conflictLevel: 0,
      pulsePhase: Math.random(),
      previewTone: null, // 'valid' | 'invalid' | null
    }));

    this._preview = null;
    this._lastSignature = '';
  }

  /**
   * Retrieve a rail object by id.
   * @param {string} railId
   * @returns {Object | null}
   */
  getRailById(railId) {
    return this.rails.find((r) => r.id === railId) || null;
  }

  /**
   * Set live preview highlight on a rail while dragging/hovering a target socket.
   * @param {string | null} railId
   * @param {boolean} valid
   */
  setPreview(railId, valid) {
    this._preview = railId ? { railId, valid: Boolean(valid) } : null;
    for (const rail of this.rails) {
      if (this._preview && rail.id === this._preview.railId) {
        rail.previewTone = this._preview.valid ? 'valid' : 'invalid';
      } else {
        rail.previewTone = null;
      }
    }
  }

  /**
   * Clear any active rail highlight preview.
   */
  clearPreview() {
    this.setPreview(null, true);
  }

  /**
   * Validate polarity alignment on a single array of FlowerNodes sharing one rail.
   * Identical non-harmonic charges ('positive' or 'negative') on the same rail conflict.
   * @param {Array<Object>} railNodes
   * @returns {{ valid: boolean, status: 'empty' | 'active' | 'aligned' | 'conflict', conflictCharge: string | null }}
   */
  evaluateCharges(railNodes) {
    if (!railNodes || railNodes.length === 0) {
      return { valid: true, status: 'empty', conflictCharge: null };
    }

    let posCount = 0;
    let negCount = 0;

    for (const node of railNodes) {
      if (node.chargeKey === 'positive') posCount += 1;
      else if (node.chargeKey === 'negative') negCount += 1;
    }

    if (posCount > 1) {
      return { valid: false, status: 'conflict', conflictCharge: 'positive' };
    }
    if (negCount > 1) {
      return { valid: false, status: 'conflict', conflictCharge: 'negative' };
    }

    return {
      valid: true,
      status: railNodes.length >= 2 ? 'aligned' : 'active',
      conflictCharge: null,
    };
  }

  /**
   * Validate whether moving/swapping `node` onto `targetSlot` preserves valid rail polarities
   * across all affected split-lane rails.
   * @param {Object} node
   * @param {Object} targetSlot
   * @param {Object | null} originSlot
   * @param {Object | null} swapNode
   * @param {Array<Object>} slots
   * @param {Array<Object>} nodes
   * @returns {{ valid: boolean, reason?: string, conflictRail?: Object, conflictCharge?: string, message?: string }}
   */
  validateMoveAlignment(node, targetSlot, originSlot, swapNode, slots, nodes) {
    if (!targetSlot || !targetSlot.railId) {
      return { valid: true };
    }

    // Build simulated post-move occupant map keyed by slot.index
    const simOccupants = new Map();
    for (const slot of slots) {
      if (slot.occupantId) {
        const occ = nodes.find((n) => n.id === slot.occupantId);
        if (occ) simOccupants.set(slot.index, occ);
      }
    }

    if (originSlot) {
      if (swapNode) {
        simOccupants.set(originSlot.index, swapNode);
      } else {
        simOccupants.delete(originSlot.index);
      }
    }
    simOccupants.set(targetSlot.index, node);

    const affectedRailIds = new Set([targetSlot.railId]);
    if (swapNode && originSlot && originSlot.railId) {
      affectedRailIds.add(originSlot.railId);
    }

    for (const railId of affectedRailIds) {
      const railSlots = slots.filter((s) => s.railId === railId);
      const railNodes = railSlots.map((s) => simOccupants.get(s.index)).filter(Boolean);
      const result = this.evaluateCharges(railNodes);

      if (!result.valid) {
        const rail = this.getRailById(railId);
        const chargeMeta = this.config.FLOWERS.charges[result.conflictCharge];
        const railName = rail ? rail.name : railId;
        const symbol = chargeMeta ? chargeMeta.symbol : result.conflictCharge;
        return {
          valid: false,
          reason: 'identical-charge-conflict',
          conflictRail: rail,
          conflictCharge: result.conflictCharge,
          message: `Conflict on ${railName}: Two (${symbol}) nodes cannot share a rail`,
        };
      }
    }

    return { valid: true };
  }

  /**
   * Re-evaluate alignment status across every rail from live slot/node state.
   * @param {Array<Object>} slots
   * @param {Array<Object>} nodes
   */
  evaluateAllRails(slots, nodes) {
    const summary = [];

    for (const rail of this.rails) {
      const railSlots = slots.filter((s) => s.railId === rail.id);
      const occupants = railSlots
        .map((s) => (s.occupantId ? nodes.find((n) => n.id === s.occupantId) : null))
        .filter(Boolean);

      const evalRes = this.evaluateCharges(occupants);
      rail.status = evalRes.status;
      rail.occupants = occupants;

      summary.push({
        railId: rail.id,
        name: rail.name,
        status: rail.status,
        count: occupants.length,
        charges: railSlots.map((s) => {
          if (s.sealed) return 'sealed';
          const occ = s.occupantId ? nodes.find((n) => n.id === s.occupantId) : null;
          return occ ? occ.chargeKey : 'open';
        }),
      });
    }

    const sig = JSON.stringify(summary);
    if (sig !== this._lastSignature) {
      this._lastSignature = sig;
      this.eventBus.emit('rail:alignment-change', { wingId: this.activeWingId, rails: summary });
    }
    return summary;
  }

  /**
   * Advance smooth rail highlight transitions and animated musical circuit pulses.
   * @param {number} dt
   */
  update(dt) {
    const motion = this.calmMotion ? 0.35 : 1;
    const smooth = 1 - Math.exp(-dt * 7.5);

    for (const rail of this.rails) {
      const targetHighlight = rail.previewTone === 'valid' ? 1 : rail.status === 'active' ? 0.35 : 0;
      const targetHarmony = rail.status === 'aligned' ? 1 : 0;
      const targetConflict =
        rail.previewTone === 'invalid' || rail.status === 'conflict' ? 1 : 0;

      rail.highlightLevel = lerp(rail.highlightLevel, targetHighlight, smooth);
      rail.harmonyLevel = lerp(rail.harmonyLevel, targetHarmony, smooth);
      rail.conflictLevel = lerp(rail.conflictLevel, targetConflict, smooth);

      const speed =
        rail.status === 'aligned'
          ? 0.42
          : rail.conflictLevel > 0.3
          ? 0.55
          : 0.18;
      rail.pulsePhase = (rail.pulsePhase + dt * speed * motion) % 1;
    }
  }

  /**
   * Sample a point along a rail's quadratic split path -> slot line for smooth pulse travel.
   * @param {Object} rail
   * @param {number} t Normalized progress in [0, 1]
   * @returns {{ x: number, y: number }}
   */
  sampleRailPoint(rail, t) {
    const u = clamp(t, 0, 1);
    const { start, control, end } = rail;
    const inv = 1 - u;
    return {
      x: inv * inv * start.x + 2 * inv * u * control.x + u * u * end.x,
      y: inv * inv * start.y + 2 * inv * u * control.y + u * u * end.y,
    };
  }
}
