import { FLOWER_STATES } from '../entities/FlowerNode.js';
import { clamp, easeOutQuart } from '../utils/math.js';

/**
 * Centralized player interaction system handling mouse/pointer hovering,
 * animated flower selection, strike actions, valid/invalid feedback,
 * particle bursts, connection arcs, and tap ripples.
 */
export class InteractionManager {
  /**
   * @param {Object} deps
   * @param {import('../config/gameConfig.js').GAME_CONFIG} deps.config
   * @param {import('./EventBus.js').EventBus} deps.eventBus
   * @param {import('../render/ParticleSystem.js').ParticleSystem} deps.particleSystem
   * @param {import('./CarillonNodeManager.js').CarillonNodeManager} [deps.carillonManager]
   * @param {import('./HarmonicMusicManager.js').HarmonicMusicManager} [deps.musicManager]
   */
  constructor({ config, eventBus, particleSystem, carillonManager = null, musicManager = null }) {
    this.config = config;
    this.eventBus = eventBus;
    this.particleSystem = particleSystem;
    this.carillonManager = carillonManager;
    this.musicManager = musicManager;

    this.enabled = false;
    this.mode = 'free'; // 'free' | 'polarity-pair'
    this.calmMotion = false;

    /** @type {Array<import('../entities/FlowerNode.js').FlowerNode>} */
    this.targets = [];
    this.hoveredFlower = null;
    this.selectedFlower = null;
    this.pointerLogical = { x: 0, y: 0, active: false };
    this._dragState = null; // { node, startX, startY, active }

    /** @type {Array<{ x: number, y: number, age: number, maxAge: number, color: string, maxR: number }>} */
    this.tapRipples = [];
    /** @type {Array<{ x1: number, y1: number, x2: number, y2: number, age: number, maxAge: number, valid: boolean }>} */
    this.connectionArcs = [];
    /** @type {Array<{ x: number, y: number, text: string, age: number, maxAge: number, color: string }>} */
    this.floatingLabels = [];
  }

  /**
   * Return CanvasEngine overlay layer for interaction ripples, arcs, and labels.
   * @returns {Object}
   */
  getLayer() {
    return {
      id: 'interaction-feedback-overlay',
      order: this.config.LAYERS.INTERACTION_FX,
      enabled: true,
      update: (dt) => this.update(dt),
      render: (_ctx, _metrics, _elapsed, engine) => this.render(engine),
    };
  }

  /**
   * Enable or disable flower target interactions cleanly.
   * @param {boolean} enabled
   */
  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled) {
      this._cancelActiveDrag();
      this.clearSelection();
      this.clearHover();
      this.pointerLogical.active = false;
    }
  }

  /**
   * Clear transient tap ripples, connection arcs, and floating status text on scene reset.
   */
  clearEffects() {
    this.tapRipples = [];
    this.connectionArcs = [];
    this.floatingLabels = [];
  }

  /**
   * Switch interaction mode ('free' | 'polarity-pair').
   * @param {'free' | 'polarity-pair'} mode
   */
  setMode(mode) {
    if (mode !== 'free' && mode !== 'polarity-pair') return;
    this._cancelActiveDrag();
    this.mode = mode;
    this.clearSelection();
    this.eventBus.emit('interaction:mode-change', { mode });
  }

  /**
   * Set current interactive FlowerNode list.
   * @param {Array<import('../entities/FlowerNode.js').FlowerNode>} targets
   */
  setTargets(targets) {
    this.targets = Array.isArray(targets) ? targets : [];
  }

  /**
   * Clear hover highlight across all targets.
   */
  clearHover() {
    for (const flower of this.targets) {
      flower.hovered = false;
    }
    this.hoveredFlower = null;
  }

  /**
   * Select a specific flower smoothly and deselect all others.
   * @param {import('../entities/FlowerNode.js').FlowerNode | null} flower
   */
  selectFlower(flower) {
    const previous = this.selectedFlower;
    for (const item of this.targets) {
      if (item === flower) {
        item.select();
      } else {
        item.deselect();
      }
    }
    this.selectedFlower = flower || null;
    if (this.selectedFlower && this.selectedFlower !== previous) {
      this.eventBus.emit('interaction:select', { flower: this.selectedFlower, previous });
    }
  }

  /**
   * Clear current selection smoothly.
   */
  clearSelection() {
    this.selectFlower(null);
  }

  /**
   * Handle logical pointer movement and update hover targets.
   * @param {number} lx
   * @param {number} ly
   * @returns {import('../entities/FlowerNode.js').FlowerNode | null}
   */
  handlePointerMove(lx, ly) {
    this.pointerLogical.x = lx;
    this.pointerLogical.y = ly;
    this.pointerLogical.active = true;

    if (!this.enabled) return null;

    // Handle active node drag smoothly with intelligent rail repulsion
    if (this._dragState && this.carillonManager) {
      const threshold = this.config.CARILLON?.dragThresholdPx ?? 8;
      const dist = Math.hypot(lx - this._dragState.startX, ly - this._dragState.startY);
      if (!this._dragState.active && dist >= threshold) {
        this._dragState.active = true;
        this.selectFlower(this._dragState.node);
      }
      if (this._dragState.active) {
        const resolved = this.carillonManager.resolveDragCoordinates(this._dragState.node, lx, ly);
        this._dragState.resolvedX = resolved.x;
        this._dragState.resolvedY = resolved.y;
        this._dragState.deflected = Boolean(resolved.deflected);
        this._dragState.node.setDragPosition(resolved.x, resolved.y);

        // If cursor is in-bounds and wasn't deflected from a conflicting rail, allow socket preview at resolved point;
        // otherwise use raw cursor when out-of-bounds so bounds validation works cleanly on release.
        const clampedCheck = this.carillonManager.clampToBounds(lx, ly);
        const previewX = clampedCheck.inBounds ? resolved.x : lx;
        const previewY = clampedCheck.inBounds ? resolved.y : ly;
        this.carillonManager.updatePreview(this._dragState.node, previewX, previewY);
        return this._dragState.node;
      }
    }

    let hit = null;
    for (const flower of this.targets) {
      const over = flower.containsPoint(lx, ly);
      flower.hovered = over && hit === null;
      if (flower.hovered) {
        hit = flower;
      }
    }
    this.hoveredFlower = hit;

    if (this.carillonManager) {
      this.carillonManager.updatePreview(!hit ? this.selectedFlower : null, lx, ly);
    }
    return hit;
  }

  /**
   * Handle pointer up: finish drag-and-drop move/swap or finalize click strike.
   * @param {number} lx
   * @param {number} ly
   * @returns {Object | null}
   */
  handlePointerUp(lx, ly) {
    if (!this._dragState) return null;
    const state = this._dragState;
    this._dragState = null;

    if (!state.active || !this.carillonManager) {
      return null;
    }

    // If raw pointer ended outside playfield bounds, honor bounds rejection (no corner-snap exploit);
    // otherwise validate at the collision-resolved drag coordinate so deflected drags cannot drop onto a conflicting rail.
    const boundsRes = this.carillonManager.clampToBounds(lx, ly);
    const dropX = boundsRes.inBounds ? (state.resolvedX ?? lx) : lx;
    const dropY = boundsRes.inBounds ? (state.resolvedY ?? ly) : ly;
    const res = this.carillonManager.attemptMoveToPoint(state.node, dropX, dropY);
    if (this.musicManager && res.action !== 'reseat') {
      this.musicManager.recordMoveFeedback(Boolean(res.valid));
    }
    if (res.valid && res.targetSlot) {
      this._addTapRipple(res.targetSlot.x, res.targetSlot.y, this.config.INTERACTION.validColor, 62);
      if (res.message) {
        this._addFloatingLabel(
          res.targetSlot.x,
          res.targetSlot.y - state.node.radius * 1.45,
          res.message,
          this.config.INTERACTION.validColor
        );
      }
    } else {
      this._addTapRipple(state.node.anchorX, state.node.anchorY, this.config.INTERACTION.invalidColor, 56);
      this._addFloatingLabel(
        state.node.anchorX,
        state.node.anchorY - state.node.radius * 1.45,
        res.message || 'Invalid Anchor',
        this.config.INTERACTION.invalidColor
      );
    }
    return res;
  }

  /**
   * Handle logical pointer click/tap: selects, strikes, moves to mount, validates, and spawns FX.
   * @param {number} lx
   * @param {number} ly
   * @returns {{ action: string, valid: boolean, flower: Object | null, message: string }}
   */
  handlePointerDown(lx, ly, pointerType = 'mouse') {
    if (!this.enabled) {
      return { action: 'ignored', valid: false, flower: null, message: '' };
    }

    const touchPad = pointerType === 'touch' ? 14 : 0;
    const target = this.targets.find((f) => f.containsPoint(lx, ly, touchPad)) || null;
    if (!target) {
      // Click-to-move: if a flower is selected and player clicked an open or sealed mount socket
      if (this.selectedFlower && this.carillonManager) {
        const snapR = (this.config.CARILLON?.snapRadius ?? 82) + touchPad;
        const slotHit = this.carillonManager.findNearestSlot(lx, ly, snapR);
        if (slotHit) {
          const moveOutcome = this.carillonManager.attemptMoveToPoint(
            this.selectedFlower,
            slotHit.x,
            slotHit.y
          );
          if (this.musicManager && moveOutcome.action !== 'reseat') {
            this.musicManager.recordMoveFeedback(Boolean(moveOutcome.valid));
          }
          const color = moveOutcome.valid
            ? this.config.INTERACTION.validColor
            : this.config.INTERACTION.invalidColor;
          this._addTapRipple(slotHit.x, slotHit.y, color, 62);
          if (moveOutcome.message) {
            this._addFloatingLabel(slotHit.x, slotHit.y - 68, moveOutcome.message, color);
          }
          return {
            action: moveOutcome.action,
            valid: moveOutcome.valid,
            flower: this.selectedFlower,
            message: moveOutcome.message,
          };
        }
      }

      this.clearSelection();
      if (this.carillonManager) this.carillonManager.clearPreview();
      this._addTapRipple(lx, ly, 'rgba(235, 208, 139, 0.72)', 38);
      this.particleSystem.burst(lx, ly, 10, 'spark', {
        colors: ['gold', 'cyan'],
        minSpeed: 30,
        maxSpeed: 85,
        sizeScale: 0.85,
      });
      return {
        action: 'background-tap',
        valid: true,
        flower: null,
        message: 'Selection cleared · Click or drag any Carillon node',
      };
    }

    // Begin potential drag if flower is awakened & CarillonNodeManager is attached
    if (this.carillonManager && target.state !== FLOWER_STATES.BUD && target.bloomProgress >= 0.45) {
      this._dragState = { node: target, startX: lx, startY: ly, active: false };
    }

    return this.interactWithFlower(target);
  }

  /**
   * Move the currently selected Carillon node one slot left/right via keyboard.
   * @param {number} dir
   */
  moveSelectedByStep(dir) {
    if (!this.enabled || !this.carillonManager) {
      return { action: 'ignored', valid: false, flower: null, message: '' };
    }
    if (this._dragState?.active) {
      return {
        action: 'drag-locked',
        valid: false,
        flower: this._dragState.node,
        message: 'Release the dragged node before stepping slots',
      };
    }
    if (!this.selectedFlower) {
      return {
        action: 'no-selection',
        valid: false,
        flower: null,
        message: 'Select a Carillon node first (Click, 1–4, or ←/→)',
      };
    }
    const res = this.carillonManager.moveByStep(this.selectedFlower, dir);
    if (this.musicManager && res.action !== 'reseat') {
      this.musicManager.recordMoveFeedback(Boolean(res.valid));
    }
    if (res.valid && res.targetSlot) {
      this._addTapRipple(res.targetSlot.x, res.targetSlot.y, this.config.INTERACTION.validColor, 62);
      if (res.message) {
        this._addFloatingLabel(
          res.targetSlot.x,
          res.targetSlot.y - this.selectedFlower.radius * 1.45,
          res.message,
          this.config.INTERACTION.validColor
        );
      }
    } else if (!res.valid) {
      this._addTapRipple(this.selectedFlower.x, this.selectedFlower.y, this.config.INTERACTION.invalidColor, 56);
      if (res.message) {
        this._addFloatingLabel(
          this.selectedFlower.x,
          this.selectedFlower.y - this.selectedFlower.radius * 1.5,
          res.message,
          this.config.INTERACTION.invalidColor
        );
      }
    }
    return { ...res, flower: this.selectedFlower };
  }

  _cancelActiveDrag() {
    if (this._dragState) {
      if (this._dragState.active) {
        this._dragState.node.snapBackToAnchor();
      }
      this._dragState = null;
    }
    if (this.carillonManager) {
      this.carillonManager.clearPreview();
    }
  }

  /**
   * Execute selection + strike + validation logic on a specific FlowerNode.
   * @param {import('../entities/FlowerNode.js').FlowerNode} target
   * @returns {{ action: string, valid: boolean, flower: Object, message: string }}
   */
  interactWithFlower(target) {
    // 1. Dormant bud or strike cooldown guard -> authentic invalid feedback
    if (target.state === FLOWER_STATES.BUD || target.bloomProgress < 0.45) {
      return this._rejectAction(target, 'Still Dormant · Wait for Bloom');
    }

    if (target.cooldownRemaining > 0) {
      return this._rejectAction(target, 'Resonance Recovering…');
    }

    // 2. Polarity-Pair Validation Mode
    if (this.mode === 'polarity-pair') {
      const previous = this.selectedFlower;
      if (!previous || previous === target) {
        this.selectFlower(target);
        target.strike(1.0);
        target.triggerValidFeedback();
        this._spawnSpeciesBurst(target, 18);
        this._addTapRipple(target.x, target.y, target.species.palette.core, 64);
        const musicOutcome = this._recordStrikeMusic(target);
        const floatText = musicOutcome?.blockedBySpore
          ? musicOutcome.purifiedOnStrike
            ? '✦ Purified!'
            : 'Damped by Spores'
          : musicOutcome?.chordResolved
          ? `✦ ${musicOutcome.chordResolved.name}`
          : `Selected ${target.species.name} (${target.charge.symbol})`;
        this._addFloatingLabel(
          target.x,
          target.y - target.radius * 1.5,
          floatText,
          musicOutcome?.blockedBySpore && !musicOutcome.purifiedOnStrike
            ? '#f07fb2'
            : this.config.INTERACTION.validColor
        );
        const msg = musicOutcome?.blockedBySpore
          ? musicOutcome.message
          : musicOutcome?.chordResolved
          ? `Chord Resonated: ${musicOutcome.chordResolved.name} (${musicOutcome.chordResolved.notes.join('–')})`
          : `Selected ${target.species.name} (${target.charge.symbol}) · Click a second flower to test rail polarity`;
        this.eventBus.emit('interaction:valid', { flower: target, message: msg });
        return {
          action: musicOutcome?.blockedBySpore ? 'spore-damped' : 'pair-start',
          valid: !musicOutcome?.blockedBySpore || Boolean(musicOutcome.purifiedOnStrike),
          flower: target,
          message: msg,
        };
      }

      const compatible =
        previous.chargeKey !== target.chargeKey ||
        previous.chargeKey === 'harmonic' ||
        target.chargeKey === 'harmonic';

      if (!compatible) {
        this._addConnectionArc(previous, target, false);
        const msg = `Polarity Conflict: ${previous.species.name} (${previous.charge.symbol}) matches ${target.species.name} (${target.charge.symbol})`;
        return this._rejectAction(target, 'Same Charge Conflict!', msg);
      }

      // Compatible pair!
      this._addConnectionArc(previous, target, true);
      previous.triggerValidFeedback();
      this.selectFlower(target);
      target.strike(1.2);
      target.triggerValidFeedback();
      this._spawnSpeciesBurst(target, 22);
      this._addTapRipple(target.x, target.y, this.config.INTERACTION.validColor, 72);
      const musicOutcome = this._recordStrikeMusic(target);
      this._addFloatingLabel(
        target.x,
        target.y - target.radius * 1.55,
        musicOutcome?.blockedBySpore
          ? musicOutcome.purifiedOnStrike
            ? '✦ Purified!'
            : 'Damped by Spores'
          : musicOutcome?.chordResolved
          ? `✦ ${musicOutcome.chordResolved.name}`
          : 'Harmonic Pair ✓',
        musicOutcome?.blockedBySpore && !musicOutcome.purifiedOnStrike
          ? '#f07fb2'
          : this.config.INTERACTION.validColor
      );
      const msg = musicOutcome?.blockedBySpore
        ? musicOutcome.message
        : musicOutcome?.chordResolved
        ? `Chord Resonated: ${musicOutcome.chordResolved.name} · ${previous.species.name} + ${target.species.name}`
        : `Harmonic Pair ✓ · ${previous.species.name} (${previous.charge.symbol}) + ${target.species.name} (${target.charge.symbol})`;
      this.eventBus.emit('interaction:valid', { flower: target, previous, message: msg });
      return {
        action: musicOutcome?.blockedBySpore ? 'spore-damped' : 'pair-valid',
        valid: !musicOutcome?.blockedBySpore || Boolean(musicOutcome.purifiedOnStrike),
        flower: target,
        message: msg,
      };
    }

    // 3. Free Strike Mode (select + valid strike + species burst + Web Audio music)
    this.selectFlower(target);
    target.strike(1.15);
    target.triggerValidFeedback();
    this._spawnSpeciesBurst(target, 22);
    this._addTapRipple(target.x, target.y, target.species.palette.core, 68);
    const musicOutcome = this._recordStrikeMusic(target);
    this._addFloatingLabel(
      target.x,
      target.y - target.radius * 1.55,
      musicOutcome?.blockedBySpore
        ? musicOutcome.purifiedOnStrike
          ? '✦ Purified!'
          : 'Damped by Spores'
        : musicOutcome?.chordResolved
        ? `✦ ${musicOutcome.chordResolved.name}`
        : `${target.species.note} · ${target.species.name}`,
      musicOutcome?.blockedBySpore && !musicOutcome.purifiedOnStrike
        ? '#f07fb2'
        : musicOutcome?.chordResolved
        ? this.config.PALETTE.gold.pale
        : target.species.palette.core
    );

    const msg = musicOutcome?.blockedBySpore
      ? musicOutcome.message
      : musicOutcome?.chordResolved
      ? `✦ Harmonic Chord Resonated: ${musicOutcome.chordResolved.name} (${musicOutcome.chordResolved.notes.join('–')})`
      : `Struck ${target.species.name} (${target.species.note}) · ${target.charge.label} (${target.charge.symbol})`;
    this.eventBus.emit('interaction:strike', { flower: target, message: msg });
    this.eventBus.emit('interaction:valid', { flower: target, message: msg });
    return {
      action: musicOutcome?.blockedBySpore ? 'spore-damped' : 'strike',
      valid: !musicOutcome?.blockedBySpore || Boolean(musicOutcome.purifiedOnStrike),
      flower: target,
      message: msg,
    };
  }

  /**
   * Select and interact with a specific flower slot index (0-based).
   * @param {number} slotIndex
   * @returns {Object}
   */
  selectSlot(slotIndex) {
    if (!this.enabled) {
      return { action: 'ignored', valid: false, flower: null, message: '' };
    }
    if (slotIndex < 0 || slotIndex >= this.targets.length) {
      return { action: 'invalid-slot', valid: false, flower: null, message: 'No bloom in slot' };
    }
    if (this._dragState?.active) {
      return {
        action: 'drag-locked',
        valid: false,
        flower: this._dragState.node,
        message: 'Release the dragged node before selecting another slot',
      };
    }
    return this.interactWithFlower(this.targets[slotIndex]);
  }

  /**
   * Cycle selection smoothly across active flowers by +1 or -1.
   * @param {number} dir
   * @returns {Object}
   */
  cycleSelection(dir) {
    if (!this.enabled || this.targets.length === 0) {
      return { action: 'ignored', valid: false, flower: null, message: '' };
    }
    if (this._dragState?.active) {
      return {
        action: 'drag-locked',
        valid: false,
        flower: this._dragState.node,
        message: 'Release the dragged node before cycling selection',
      };
    }
    const curIdx = this.selectedFlower ? this.targets.indexOf(this.selectedFlower) : -1;
    const nextIdx =
      curIdx === -1
        ? dir > 0
          ? 0
          : this.targets.length - 1
        : (curIdx + dir + this.targets.length) % this.targets.length;
    const nextFlower = this.targets[nextIdx];
    this.selectFlower(nextFlower);
    this._addTapRipple(nextFlower.x, nextFlower.y, this.config.PALETTE.gold.bright, 48);
    return {
      action: 'select',
      valid: true,
      flower: nextFlower,
      message: `Selected [${nextIdx + 1}] ${nextFlower.species.name} · Press Space or Enter to strike`,
    };
  }

  /**
   * Strike the currently selected flower, or guide the user if none is selected.
   * @returns {Object}
   */
  strikeSelected() {
    if (!this.enabled || this.targets.length === 0) {
      return { action: 'ignored', valid: false, flower: null, message: '' };
    }
    if (this._dragState?.active) {
      return {
        action: 'drag-locked',
        valid: false,
        flower: this._dragState.node,
        message: 'Release the dragged node before striking',
      };
    }
    if (!this.selectedFlower) {
      const first = this.targets[0];
      this._addTapRipple(first.x, first.y, this.config.PALETTE.gold.bright, 52);
      this._addFloatingLabel(
        first.x,
        first.y - first.radius * 1.5,
        'Select 1–4 or ←/→ first',
        this.config.PALETTE.gold.bright
      );
      return {
        action: 'no-selection',
        valid: false,
        flower: null,
        message: 'Select a bloom first (Click, 1–4, or ←/→)',
      };
    }
    return this.interactWithFlower(this.selectedFlower);
  }

  /**
   * Handle keyboard selection/strike shortcuts inside the interactive Chamber.
   * @param {string} key
   * @returns {{ handled: boolean, result?: Object }}
   */
  handleKeyDown(key) {
    if (!this.enabled || this.targets.length === 0) return { handled: false };

    if (/^[1-9]$/.test(key)) {
      const idx = Number(key) - 1;
      if (idx < this.targets.length) {
        return { handled: true, result: this.selectSlot(idx) };
      }
    }

    if (key === 'ArrowRight' || key === 'ArrowLeft') {
      return { handled: true, result: this.cycleSelection(key === 'ArrowRight' ? 1 : -1) };
    }

    if (key === 'Enter' || key === ' ') {
      const res = this.strikeSelected();
      return { handled: res.action !== 'no-selection' || Boolean(this.selectedFlower), result: res };
    }

    if (key === 'Backspace' && this.selectedFlower) {
      this.clearSelection();
      return {
        handled: true,
        result: { action: 'deselect', valid: true, flower: null, message: 'Selection cleared' },
      };
    }

    return { handled: false };
  }

  /**
   * Advance active ripples, connection arcs, and floating feedback labels.
   * @param {number} dt
   */
  update(dt) {
    this._tickList(this.tapRipples, dt);
    this._tickList(this.connectionArcs, dt);
    this._tickList(this.floatingLabels, dt);
  }

  /**
   * Render pointer aura, tap ripples, connection arcs, and floating labels in logical space.
   * @param {import('../core/CanvasEngine.js').CanvasEngine} engine
   */
  render(engine) {
    if (!this.enabled && this.tapRipples.length === 0 && this.floatingLabels.length === 0) {
      return;
    }

    engine.withLogicalSpace((ctx) => {
      // 1. Subtle interactive pointer halo when hovering a flower
      if (this.enabled && this.hoveredFlower && this.pointerLogical.active) {
        ctx.save();
        ctx.strokeStyle = this.hoveredFlower.species.palette.core;
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(this.pointerLogical.x, this.pointerLogical.y, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 2. Tap ripples
      for (const r of this.tapRipples) {
        const t = clamp(r.age / r.maxAge, 0, 1);
        const rad = 8 + easeOutQuart(t) * r.maxR;
        ctx.save();
        ctx.strokeStyle = r.color;
        ctx.globalAlpha = (1 - t) * 0.72;
        ctx.lineWidth = 2.0 * (1 - t * 0.5);
        ctx.beginPath();
        ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 3. Harmonic / Dissonance connection arcs
      for (const arc of this.connectionArcs) {
        const t = clamp(arc.age / arc.maxAge, 0, 1);
        const midX = (arc.x1 + arc.x2) * 0.5;
        const midY = (arc.y1 + arc.y2) * 0.5 - (arc.valid ? 58 : 18);
        const color = arc.valid
          ? this.config.INTERACTION.validColor
          : this.config.INTERACTION.invalidColor;

        ctx.save();
        ctx.strokeStyle = color;
        ctx.globalAlpha = (1 - t) * 0.85;
        ctx.lineWidth = arc.valid ? 2.6 : 2.2;
        if (!arc.valid) ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(arc.x1, arc.y1);
        ctx.quadraticCurveTo(midX, midY, arc.x2, arc.y2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // 4. Floating feedback labels
      for (const lbl of this.floatingLabels) {
        const t = clamp(lbl.age / lbl.maxAge, 0, 1);
        const liftY = lbl.y - easeOutQuart(t) * 26;
        const alpha = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;

        ctx.save();
        ctx.globalAlpha = clamp(alpha, 0, 1);
        ctx.font = '600 13px "JetBrains Mono", Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(3, 13, 9, 0.78)';
        ctx.fillText(lbl.text, lbl.x + 1, liftY + 1);
        ctx.fillStyle = lbl.color;
        ctx.fillText(lbl.text, lbl.x, liftY);
        ctx.restore();
      }
    });
  }

  /**
   * Apply unified invalid-action feedback across FlowerNode, particles, and overlay.
   */
  _rejectAction(target, shortLabel, detailMessage = shortLabel) {
    this.selectFlower(target);
    target.triggerInvalidFeedback();
    if (this.musicManager) {
      this.musicManager.recordMoveFeedback(false);
    }
    this.particleSystem.burst(target.x, target.y, 14, 'spark', {
      colors: ['crimson', 'amber'],
      minSpeed: 40,
      maxSpeed: 105,
      sizeScale: 0.9,
    });
    this._addTapRipple(target.x, target.y, this.config.INTERACTION.invalidColor, 54);
    this._addFloatingLabel(
      target.x,
      target.y - target.radius * 1.55,
      shortLabel,
      this.config.INTERACTION.invalidColor
    );
    this.eventBus.emit('interaction:invalid', { flower: target, message: detailMessage });
    return { action: 'invalid', valid: false, flower: target, message: detailMessage };
  }

  _recordStrikeMusic(target) {
    if (!this.musicManager) return null;
    return this.musicManager.recordStrike(target);
  }

  _spawnSpeciesBurst(target, count) {
    this.particleSystem.burst(target.x, target.y, count, 'spark', {
      colors: [target.species.glowKey, 'gold'],
    });
  }

  _addTapRipple(x, y, color, maxR) {
    this.tapRipples.push({
      x,
      y,
      age: 0,
      maxAge: this.config.INTERACTION.tapRippleDurationSec,
      color,
      maxR,
    });
  }

  _addConnectionArc(fromFlower, toFlower, valid) {
    this.connectionArcs.push({
      x1: fromFlower.x,
      y1: fromFlower.y,
      x2: toFlower.x,
      y2: toFlower.y,
      age: 0,
      maxAge: 0.75,
      valid,
    });
  }

  _addFloatingLabel(x, y, text, color) {
    this.floatingLabels.push({
      x,
      y,
      text,
      age: 0,
      maxAge: this.config.INTERACTION.floatingLabelDurationSec,
      color,
    });
  }

  _tickList(list, dt) {
    for (let i = list.length - 1; i >= 0; i -= 1) {
      list[i].age += dt;
      if (list[i].age >= list[i].maxAge) {
        list.splice(i, 1);
      }
    }
  }
}
