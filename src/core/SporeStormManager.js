import { clamp, easeOutQuart, lerp, randomRange } from '../utils/math.js';
import { FLOWER_STATES } from '../entities/FlowerNode.js';

/**
 * Dynamic Spore-Drift contamination hazard controller.
 * Manages fair wing-specific grace periods, timed telegraphs, drifting cloud zones,
 * gradual node contamination/purification rates, and player cleanse counterplay.
 */
export class SporeStormManager {
  /**
   * @param {Object} deps
   * @param {import('../config/gameConfig.js').GAME_CONFIG} deps.config
   * @param {import('./EventBus.js').EventBus} deps.eventBus
   * @param {import('./CarillonNodeManager.js').CarillonNodeManager} deps.carillonManager
   * @param {import('../render/ParticleSystem.js').ParticleSystem} [deps.particleSystem]
   * @param {import('../audio/AudioEngine.js').AudioEngine} [deps.audioEngine]
   */
  constructor({ config, eventBus, carillonManager, particleSystem = null, audioEngine = null }) {
    this.config = config;
    this.eventBus = eventBus;
    this.carillonManager = carillonManager;
    this.particleSystem = particleSystem;
    this.audioEngine = audioEngine;

    this.activeWingId = config.LEVELS[0].id;
    this.enabled = false;
    this.calmMotion = false;
    this.pacified = false;

    this.stormElapsed = 0;
    this.spawnTimer = 6.0;
    this.escalationFactor = 1.0;

    /** @type {Array<Object>} */
    this.clouds = [];
    this._cloudSeq = 1;
    this._lastSig = '';

    this.metrics = {
      status: 'calm', // 'calm' | 'telegraph' | 'active' | 'infected'
      cloudCount: 0,
      telegraphCount: 0,
      contaminatedNames: [],
      warnedNames: [],
      avgSporeLevel: 0,
      maxSporeLevel: 0,
      contaminationPct: 0,
    };

    this.loadWing(this.activeWingId);
  }

  /**
   * Initialize storm pacing and reset active clouds/contamination for a wing.
   * @param {string} wingId
   */
  loadWing(wingId) {
    this.activeWingId = wingId;
    const wingCfg = this._getWingConfig();
    this.stormElapsed = 0;
    this.spawnTimer = wingCfg.graceSec;
    this.escalationFactor = 1.0;
    this.pacified = false;
    this.clouds = [];
    this._lastSig = '';

    for (const node of this.carillonManager.nodes) {
      node.sporeLevel = 0;
      node.isContaminated = false;
    }

    this._syncMetrics(true);
  }

  /**
   * Reset storm timer and clear all contamination cleanly.
   */
  reset() {
    this.loadWing(this.activeWingId);
  }

  /**
   * Enable or disable storm progression cleanly (enabled in Conservatory Chamber).
   * @param {boolean} enabled
   */
  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled) {
      this.clouds = [];
      this._syncMetrics(true);
    }
  }

  /**
   * Pacify any remaining spore storm smoothly when the Sanctuary Gate opens.
   */
  pacifyOnGateOpen() {
    this.pacified = true;
    for (const cloud of this.clouds) {
      cloud.phase = 'dissipating';
      cloud.age = 0;
      cloud.maxAge = 1.1;
    }
    for (const node of this.carillonManager.nodes) {
      node.cleanseSpores(1.0);
    }
    this._syncMetrics(true);
  }

  /**
   * Spawn a telegraphed drifting spore contamination zone over an active conservatory corridor.
   * @param {{ x?: number, y?: number, vx?: number, vy?: number, radius?: number }} [overrides]
   * @returns {Object}
   */
  spawnCloud(overrides = {}) {
    const wingCfg = this._getWingConfig();
    const radiusRange = this.config.SPORES?.cloudRadiusRange || [108, 134];
    const baseRadius = overrides.radius ?? randomRange(radiusRange[0], radiusRange[1]);

    // Target a fair anchor or rail lane corridor away from existing clouds when possible
    const candidates = this.carillonManager.slots.filter((s) => !s.sealed);
    const chosen =
      candidates.length > 0
        ? candidates[Math.floor((this._cloudSeq * 3) % candidates.length)]
        : { x: 640, y: 355 };

    const tx = overrides.x ?? clamp(chosen.x + randomRange(-36, 36), 215, 975);
    const ty = overrides.y ?? clamp(chosen.y + randomRange(-24, 24), 235, 470);
    const dirAngle = (this._cloudSeq % 2 === 0 ? 0.28 : -0.32) + Math.PI * (this._cloudSeq % 2);
    const speed = wingCfg.driftSpeed * this.escalationFactor;

    const cloud = {
      id: `spore-cloud-${this._cloudSeq}`,
      phase: 'telegraph', // 'telegraph' | 'active' | 'dissipating'
      x: tx,
      y: ty,
      vx: overrides.vx ?? Math.cos(dirAngle) * speed,
      vy: overrides.vy ?? Math.sin(dirAngle) * speed * 0.45,
      baseRadius,
      radius: baseRadius * 0.45,
      age: 0,
      maxAge: wingCfg.telegraphSec,
      telegraphSec: wingCfg.telegraphSec,
      activeDurationSec: wingCfg.cloudDurationSec,
      alpha: 0,
      phaseOffset: Math.random() * Math.PI * 2,
      emitAccumulator: 0,
    };

    this._cloudSeq += 1;
    this.clouds.push(cloud);
    this.audioEngine?.playSporeWarning();
    this.eventBus.emit('spore:telegraph', { cloud });
    this._syncMetrics(true);
    return cloud;
  }

  /**
   * Cleanse an individual node partially (e.g., via acoustic strike dispersion).
   * @param {Object} node
   * @param {number} [amount]
   * @returns {{ cleansed: boolean, recovered: boolean }}
   */
  cleanseNode(node, amount = this.config.SPORES?.cleanseStrikeDelta ?? 0.34) {
    if (!node || node.sporeLevel <= 0) {
      return { cleansed: false, recovered: false };
    }
    const recovered = node.cleanseSpores(amount);
    this.particleSystem?.burst(node.x, node.y, recovered ? 16 : 8, 'spark', {
      colors: ['jade', 'gold'],
      minSpeed: 35,
      maxSpeed: 105,
    });
    if (recovered) {
      this.audioEngine?.playPurify();
      this.eventBus.emit('spore:node-purified', { node });
    }
    this._syncMetrics();
    return { cleansed: true, recovered };
  }

  /**
   * Player breeze dispel ('Bloom All' ventilation pulse): shrinks active clouds & cleanses blooms.
   * @param {number} [cleanseAmount]
   */
  disperseActiveClouds(cleanseAmount = this.config.SPORES?.bloomDisperseRatio ?? 0.35) {
    let dispersedCount = 0;
    for (const cloud of this.clouds) {
      if (cloud.phase === 'active') {
        cloud.age += cloud.activeDurationSec * 0.35;
        cloud.baseRadius = Math.max(82, cloud.baseRadius * 0.88);
        dispersedCount += 1;
      }
    }
    let anyRecovered = false;
    for (const node of this.carillonManager.nodes) {
      if (node.sporeLevel > 0) {
        const res = this.cleanseNode(node, cleanseAmount);
        if (res.recovered) anyRecovered = true;
      }
    }
    if (dispersedCount > 0 && !anyRecovered) {
      this.audioEngine?.playPurify();
    }
    this._syncMetrics(true);
  }

  /**
   * Advance storm escalation timers, cloud motion, contamination build-up & recovery.
   * @param {number} dt
   */
  update(dt) {
    if (!this.enabled) return;
    const stepDt = clamp(dt, 0, 0.1);
    const wingCfg = this._getWingConfig();
    const maxEsc = this.config.SPORES?.maxEscalationMultiplier ?? 1.35;
    const escSpan = this.config.SPORES?.escalationSpanSec ?? 90;

    if (!this.pacified) {
      this.stormElapsed += stepDt;
      this.escalationFactor = clamp(1 + (this.stormElapsed / escSpan) * (maxEsc - 1), 1, maxEsc);

      const liveCount = this.clouds.filter((c) => c.phase !== 'dissipating').length;
      if (liveCount < wingCfg.maxActiveClouds) {
        this.spawnTimer -= stepDt;
        if (this.spawnTimer <= 0) {
          this.spawnCloud();
          this.spawnTimer = wingCfg.cadenceSec / this.escalationFactor;
        }
      }
    }

    // Advance cloud states & gentle drift
    const motion = this.calmMotion ? 0.55 : 1;
    for (let i = this.clouds.length - 1; i >= 0; i -= 1) {
      const c = this.clouds[i];
      c.age += stepDt;

      if (c.phase === 'telegraph') {
        const t = clamp(c.age / c.telegraphSec, 0, 1);
        c.radius = lerp(c.baseRadius * 0.45, c.baseRadius, easeOutQuart(t));
        c.alpha = 0.25 + t * 0.65;
        if (c.age >= c.telegraphSec) {
          c.phase = 'active';
          c.age = 0;
          c.maxAge = c.activeDurationSec;
          c.radius = c.baseRadius;
          this.eventBus.emit('spore:zone-active', { cloud: c });
        }
      } else if (c.phase === 'active') {
        const t = clamp(c.age / c.maxAge, 0, 1);
        const env = clamp(t / 0.14, 0, 1) * clamp((1 - t) / 0.2, 0, 1);
        c.alpha = Math.max(0.2, env * 0.92);

        const crossWind = Math.sin(this.stormElapsed * 0.9 + c.phaseOffset) * 14;
        c.x += (c.vx * motion + crossWind) * stepDt;
        c.y += c.vy * motion * stepDt;

        // Fair boundary steering so clouds stay visible inside conservatory rails
        if (c.x < 175) { c.x = 175; c.vx = Math.abs(c.vx); }
        else if (c.x > 1035) { c.x = 1035; c.vx = -Math.abs(c.vx); }
        if (c.y < 215) { c.y = 215; c.vy = Math.abs(c.vy); }
        else if (c.y > 495) { c.y = 495; c.vy = -Math.abs(c.vy); }

        // Spawn ambient floating spore particles along cloud interior
        c.emitAccumulator += stepDt * (this.calmMotion ? 2.5 : 6.0);
        if (this.particleSystem && c.emitAccumulator >= 1) {
          c.emitAccumulator -= 1;
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * c.radius * 0.72;
          this.particleSystem.spawn('spore', {
            x: c.x + Math.cos(a) * r,
            y: c.y + Math.sin(a) * r,
          });
        }

        if (c.age >= c.maxAge) {
          c.phase = 'dissipating';
          c.age = 0;
          c.maxAge = 1.1;
        }
      } else {
        const t = clamp(c.age / c.maxAge, 0, 1);
        c.alpha = (1 - t) * 0.85;
        c.radius = lerp(c.baseRadius, c.baseRadius * 0.6, t);
        if (c.age >= c.maxAge) {
          this.clouds.splice(i, 1);
        }
      }
    }

    // Update contamination build-up & safe-air purification across all active flowers
    const infectAt = this.config.SPORES?.infectionThreshold ?? 0.72;
    for (const node of this.carillonManager.nodes) {
      if (node.state === FLOWER_STATES.BUD) continue;

      const exposed =
        !this.pacified &&
        this.clouds.some(
          (c) =>
            c.phase === 'active' &&
            Math.hypot(node.x - c.x, node.y - c.y) <= c.radius + node.radius * 0.45
        );

      if (exposed) {
        node.sporeLevel = clamp(
          node.sporeLevel + wingCfg.contaminationRate * this.escalationFactor * stepDt,
          0,
          1
        );
        if (!node.isContaminated && node.sporeLevel >= infectAt) {
          node.isContaminated = true;
          this.particleSystem?.burst(node.x, node.y, 12, 'spore', {
            colors: ['amethyst', 'rose'],
            minSpeed: 28,
            maxSpeed: 88,
          });
          this.eventBus.emit('spore:node-contaminated', { node });
        }
      } else if (node.sporeLevel > 0) {
        const recovered = node.cleanseSpores(wingCfg.purifyRate * stepDt);
        if (recovered) {
          this.audioEngine?.playPurify();
          this.particleSystem?.burst(node.x, node.y, 14, 'spark', {
            colors: ['jade', 'gold'],
          });
          this.eventBus.emit('spore:node-purified', { node });
        }
      }
    }

    this._syncMetrics();
  }

  _getWingConfig() {
    return this.config.SPORES?.wings?.[this.activeWingId] || this.config.SPORES?.wings?.['wing-1'];
  }

  _syncMetrics(forceEmit = false) {
    const activeClouds = this.clouds.filter((c) => c.phase === 'active');
    const telegraphClouds = this.clouds.filter((c) => c.phase === 'telegraph');
    const warnAt = this.config.SPORES?.warningThreshold ?? 0.22;

    const nodes = this.carillonManager.nodes || [];
    let sumSpore = 0;
    let maxSpore = 0;
    for (const node of nodes) {
      const level = clamp(node.sporeLevel || 0, 0, 1);
      sumSpore += level;
      if (level > maxSpore) maxSpore = level;
    }
    const avgSporeLevel = nodes.length > 0 ? sumSpore / nodes.length : 0;
    const meterRatio = clamp(Math.max(avgSporeLevel * 0.45 + maxSpore * 0.55, activeClouds.length * 0.14), 0, 1);
    const contaminationPct = Math.round(meterRatio * 100);

    const contaminatedNames = nodes
      .filter((n) => n.isContaminated)
      .map((n) => n.species.name);
    const warnedNames = nodes
      .filter((n) => !n.isContaminated && n.sporeLevel >= warnAt)
      .map((n) => n.species.name);

    let status = 'calm';
    if (contaminatedNames.length > 0) status = 'infected';
    else if (activeClouds.length > 0 || warnedNames.length > 0) status = 'active';
    else if (telegraphClouds.length > 0) status = 'telegraph';

    this.metrics = {
      status,
      cloudCount: activeClouds.length,
      telegraphCount: telegraphClouds.length,
      contaminatedNames,
      warnedNames,
      avgSporeLevel,
      maxSporeLevel: maxSpore,
      contaminationPct,
    };

    const pctStep = Math.round(contaminationPct / 4);
    const sig = `${status}:${activeClouds.length}:${telegraphClouds.length}:${pctStep}:${contaminatedNames.join(',')}`;
    if (forceEmit || sig !== this._lastSig) {
      this._lastSig = sig;
      this.eventBus.emit('spore:update', { ...this.metrics });
    }
  }
}

