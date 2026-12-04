/**
 * Evaluates dynamic charge compatibility, identical-charge conflicts, live drag
 * warning threats, and harmonic resonance bridges across all conservatory rails.
 */
export class ChargeResonanceSystem {
  /**
   * @param {Object} deps
   * @param {import('../config/gameConfig.js').GAME_CONFIG} deps.config
   * @param {import('./EventBus.js').EventBus} deps.eventBus
   * @param {import('./RailNetworkManager.js').RailNetworkManager} deps.railManager
   * @param {import('./CollisionSystem.js').CollisionSystem} [deps.collisionSystem]
   */
  constructor({ config, eventBus, railManager, collisionSystem = null }) {
    this.config = config;
    this.eventBus = eventBus;
    this.railManager = railManager;
    this.collisionSystem = collisionSystem;

    this.resonancePairs = []; // Array<{ fromNode, toNode, rail, color }>
    this.activeWarnings = []; // Array<{ sourceNode, targetNodes, rail, chargeKey, message }>
    this.flashWarning = null; // Timed warning retained briefly after an invalid drop
    this._warningTimer = 0;

    this.metrics = {
      alignedCount: 0,
      totalRails: 0,
      resonanceRatio: 0,
      hasConflict: false,
      hasBoardConflict: false,
      warningText: '',
    };
    this._lastSig = '';
    this.highlightedChargeKey = null;
  }

  /**
   * Check whether two FlowerNodes can safely coexist on the same rail.
   * Identical non-harmonic charges ('positive' + 'positive' or 'negative' + 'negative') conflict.
   * @param {Object} nodeA
   * @param {Object} nodeB
   * @returns {{ compatible: boolean, conflictCharge: string | null }}
   */
  canCoexist(nodeA, nodeB) {
    if (!nodeA || !nodeB) {
      return { compatible: true, conflictCharge: null };
    }
    if (nodeA.chargeKey === 'harmonic' || nodeB.chargeKey === 'harmonic') {
      return { compatible: true, conflictCharge: null };
    }
    if (nodeA.chargeKey === nodeB.chargeKey) {
      return { compatible: false, conflictCharge: nodeA.chargeKey };
    }
    return { compatible: true, conflictCharge: null };
  }

  /**
   * Find existing nodes on `targetRailId` that would clash with `candidateNode`.
   * @param {Object} candidateNode
   * @param {string} targetRailId
   * @param {Array<Object>} slots
   * @param {Array<Object>} nodes
   * @returns {Array<Object>}
   */
  findConflictingSiblings(candidateNode, targetRailId, slots, nodes) {
    if (!candidateNode || !targetRailId || candidateNode.chargeKey === 'harmonic') {
      return [];
    }
    const railSlots = slots.filter((s) => s.railId === targetRailId);
    const conflicts = [];

    for (const slot of railSlots) {
      if (!slot.occupantId || slot.occupantId === candidateNode.id) continue;
      const occupant = nodes.find((n) => n.id === slot.occupantId);
      if (!occupant) continue;
      const res = this.canCoexist(candidateNode, occupant);
      if (!res.compatible) {
        conflicts.push(occupant);
      }
    }
    return conflicts;
  }

  /**
   * Trigger a timed warning indicator when an invalid charge move is rejected.
   * @param {{ node: Object, conflictingNodes: Array<Object>, rail: Object | null, chargeKey: string, message: string }} warning
   */
  triggerWarning(warning) {
    this.flashWarning = {
      sourceNode: warning.node,
      targetNodes: warning.conflictingNodes || [],
      rail: warning.rail || null,
      chargeKey: warning.chargeKey,
      message: warning.message,
    };
    this._warningTimer = this.config.RESONANCE?.warningHoldSec ?? 1.5;
    this.eventBus.emit('charge:warning', this.flashWarning);
  }

  /**
   * Highlight all nodes carrying a given charge polarity (from polarity legend hover/click).
   * @param {string | null} chargeKey
   */
  setHighlightedCharge(chargeKey) {
    this.highlightedChargeKey = chargeKey || null;
  }

  /**
   * Clear transient conflict flash banner immediately (e.g., after a valid placement).
   */
  clearWarning() {
    this.flashWarning = null;
    this._warningTimer = 0;
  }

  /**
   * Recompute live harmonic resonance bridges, active rail conflicts, and drag threats.
   * @param {Array<Object>} slots
   * @param {Array<Object>} nodes
   * @param {{ activeNode?: Object | null, targetSlot?: Object | null } | null} [dragContext=null]
   */
  evaluate(slots, nodes, dragContext = null) {
    this.resonancePairs = [];
    const warnings = [];
    let alignedCount = 0;
    let hasConflict = false;

    for (const rail of this.railManager.rails) {
      const railSlots = slots.filter((s) => s.railId === rail.id);
      const occupants = railSlots
        .map((s) => (s.occupantId ? nodes.find((n) => n.id === s.occupantId) : null))
        .filter(Boolean);

      const evalRes = this.railManager.evaluateCharges(occupants);
      if (!evalRes.valid) {
        hasConflict = true;
        const clashNodes = occupants.filter((n) => n.chargeKey === evalRes.conflictCharge);
        if (clashNodes.length >= 2) {
          warnings.push({
            sourceNode: clashNodes[0],
            targetNodes: clashNodes.slice(1),
            rail,
            chargeKey: evalRes.conflictCharge,
            message: `Identical ${evalRes.conflictCharge} charge on ${rail.name}`,
          });
        }
      } else if (evalRes.status === 'aligned' && occupants.length >= 2) {
        alignedCount += 1;
        for (let i = 0; i < occupants.length - 1; i += 1) {
          this.resonancePairs.push({
            fromNode: occupants[i],
            toNode: occupants[i + 1],
            rail,
            color: rail.color,
          });
        }
      }
    }

    // Live drag / hover threat detection
    if (dragContext?.activeNode && dragContext?.targetSlot && !dragContext.targetSlot.sealed) {
      const { activeNode, targetSlot } = dragContext;
      if (targetSlot.index !== activeNode.slotIndex) {
        const clashSiblings = this.findConflictingSiblings(
          activeNode,
          targetSlot.railId,
          slots,
          nodes
        );
        // Check if occupant at targetSlot would be swapped away (so it wouldn't clash if it's the only match)
        const swappedOut = targetSlot.occupantId
          ? nodes.find((n) => n.id === targetSlot.occupantId)
          : null;
        const remainingClash = clashSiblings.filter((s) => s !== swappedOut);

        if (remainingClash.length > 0) {
          hasConflict = true;
          const rail = this.railManager.getRailById(targetSlot.railId);
          const chargeMeta = this.config.FLOWERS.charges[activeNode.chargeKey];
          warnings.push({
            sourceNode: activeNode,
            targetNodes: remainingClash,
            rail,
            chargeKey: activeNode.chargeKey,
            message: `Warning: Two ${chargeMeta?.shortLabel || activeNode.chargeKey} blooms cannot share ${rail?.name || 'this rail'}`,
          });
        }
      }
    }

    this.activeWarnings = warnings;
    const collisionWarning = this.collisionSystem?.activeCollisions?.[0] || null;
    if (collisionWarning && !hasConflict) {
      hasConflict = true;
    }
    const totalRails = this.railManager.rails.length;
    const warningText =
      warnings[0]?.message ||
      collisionWarning?.message ||
      (this.flashWarning ? this.flashWarning.message : '');

    this.metrics = {
      alignedCount,
      totalRails,
      resonanceRatio: totalRails > 0 ? alignedCount / totalRails : 0,
      hasConflict: hasConflict || Boolean(this.flashWarning),
      hasBoardConflict: hasConflict,
      warningText,
    };

    const sig = `${alignedCount}/${totalRails}:${hasConflict}:${warningText}`;
    if (sig !== this._lastSig) {
      this._lastSig = sig;
      this.eventBus.emit('resonance:update', { ...this.metrics });
    }

    return this.metrics;
  }

  /**
   * Advance timed warning decay.
   * @param {number} dt
   */
  update(dt) {
    if (this._warningTimer > 0) {
      this._warningTimer = Math.max(0, this._warningTimer - dt);
      if (this._warningTimer === 0) {
        this.flashWarning = null;
        if (this.activeWarnings.length === 0 && !this.metrics.hasBoardConflict) {
          this.metrics.hasConflict = false;
          this.metrics.warningText = '';
          this._lastSig = '';
          this.eventBus.emit('resonance:update', { ...this.metrics });
        }
      }
    }
  }
}

