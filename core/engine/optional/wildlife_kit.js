window.DIORAMA_ACTION_LIBRARY = {
  // 1) 兔类骨骼组 (rig: quadruped_rabbit)
  crouch_hop:    { rig: 'quadruped_rabbit', name: '三段式蓄力兔跳', blendSec: 0.16, params: { hopHeight: 0.16, hopFreq: 4.8, stretch: 1.12 } },
  stand_alert:   { rig: 'quadruped_rabbit', name: '后腿直立张望',   blendSec: 0.24, params: { standPitch: -0.66, scanSpeed: 1.8 } },
  groom_face:    { rig: 'quadruped_rabbit', name: '坐立前爪洗脸',   blendSec: 0.22, params: { pawFreq: 11.0, earRubAmp: 0.28 } },
  forage_nibble: { rig: 'quadruped_rabbit', name: '低头轻啃草',     blendSec: 0.20, params: { nibbleFreq: 9.5, headPitch: 0.46 } },
  loaf_nap:      { rig: 'quadruped_rabbit', name: '蜷团打盹',       blendSec: 0.30, params: { breathAmp: 0.025, earFold: -0.65 } },
  flee_dash:     { rig: 'quadruped_rabbit', name: '受惊疾跳回笼',   blendSec: 0.12, params: { speedMul: 2.2, hopHeight: 0.24 } },
  // 2) 猫/狐四足骨骼组 (rig: quadruped_cat_fox)
  walk_trot:     { rig: 'quadruped_cat_fox', name: '对角漫步/小跑', blendSec: 0.20, params: { strideAmp: 0.48, walkSpeed: 6.2 } },
  sit_tail:      { rig: 'quadruped_cat_fox', name: '端坐轻摇尾',    blendSec: 0.25, params: { tailSpeed: 2.1, headTilt: 0.16 } },
  groom_paw:     { rig: 'quadruped_cat_fox', name: '抬爪舔毛洗脸',  blendSec: 0.22, params: { lickFreq: 8.5, pawLift: 0.55 } },
  stretch_bow:   { rig: 'quadruped_cat_fox', name: '弓背伸大懒腰',  blendSec: 0.26, params: { bowPitch: 0.38, holdSec: 1.2 } },
  curl_sleep:    { rig: 'quadruped_cat_fox', name: '蜷团闭眼睡',    blendSec: 0.30, params: { breathFreq: 1.6, curlRoll: 0.32 } },
  pounce_play:   { rig: 'quadruped_cat_fox', name: '伏身轻跃扑草',  blendSec: 0.15, params: { pounceDist: 0.45, hopY: 0.18 } },
  pet_rub:       { rig: 'quadruped_cat_fox', name: '抚摸蹭手反应',  blendSec: 0.14, params: { duration: 2.8, tailWag: 9.0 } },
  // 3) 禽鸟/水禽骨骼组 (rig: bird_waterfowl / bird_perch)
  swim_glide:      { rig: 'bird_waterfowl', name: '错相游水',       blendSec: 0.24, params: { bobAmp: 0.018, paddleFreq: 4.2 } },
  dabble_dive:     { rig: 'bird_waterfowl', name: '倒立翘尾扎猛子', blendSec: 0.22, params: { divePitch: 1.30, duration: 2.2 } },
  wing_flap_shake: { rig: 'bird_waterfowl', name: '水面扑翅甩水',   blendSec: 0.16, params: { flapFreq: 18.0, duration: 1.4 } },
  preen_back:      { rig: 'bird_waterfowl', name: '扭头理背羽',     blendSec: 0.24, params: { neckTurn: 1.15, peckFreq: 7.0 } },
  waddle_walk:     { rig: 'bird_waterfowl', name: '河滩摇摆走',     blendSec: 0.22, params: { waddleRoll: 0.18, stepFreq: 6.5 } },
  stalk_walk:      { rig: 'bird_waterfowl', name: '高抬腿潜行',     blendSec: 0.24, params: { strideAmp: 0.44, walkSpeed: 5.2 } },
  one_leg_rest:    { rig: 'bird_waterfowl', name: '单脚独立缩颈',   blendSec: 0.30, params: { tuckAngle: 1.15, swayAmp: 0.03 } },
  strike_peck:     { rig: 'bird_waterfowl', name: 'S颈闪电刺水',    blendSec: 0.14, params: { strikeSpeed: 12.0, dipAngle: 0.72 } },
  wing_preen:      { rig: 'bird_waterfowl', name: '半展翼理羽',     blendSec: 0.24, params: { wingOpen: 0.55, preenFreq: 6.5 } },
  soar_circle:     { rig: 'bird_waterfowl', name: '展翼绕河盘旋',   blendSec: 0.18, params: { climbH: 3.8, flapFreq: 11.0 } },
  perch_bob:       { rig: 'bird_perch',     name: '蹲线轻晃',       blendSec: 0.20, params: { bobAmp: 0.012, lookInterval: 1.8 } },
  wire_hop:        { rig: 'bird_perch',     name: '沿线小跳横移',   blendSec: 0.14, params: { hopY: 0.07, hopSpan: 0.03 } },
  preen_wing:      { rig: 'bird_perch',     name: '歪头啄翅理羽',   blendSec: 0.20, params: { peckFreq: 9.0, headYaw: 0.85 } },
  tail_flick:      { rig: 'bird_perch',     name: '翘尾轻点',       blendSec: 0.15, params: { flickAmp: 0.32, flickFreq: 5.5 } },
  hover_scan:      { rig: 'bird_perch',     name: '水面悬停振翅',   blendSec: 0.14, params: { flapFreq: 28.0, hoverY: 1.1 } },
  arrow_dive:      { rig: 'bird_perch',     name: '箭影扎水捕鱼',   blendSec: 0.10, params: { diveDur: 1.8 } },
  // 4) 水生/溶洞/昆虫组
  cruise_swim:     { rig: 'fish_aquatic',   name: '慢游摆尾',       blendSec: 0.25, params: { spdMul: 1.0, tailFreq: 6.5 } },
  hover_pause:     { rig: 'fish_aquatic',   name: '悬停轻摆鳍',     blendSec: 0.28, params: { spdMul: 0.08, tailFreq: 2.8 } },
  burst_dart:      { rig: 'fish_aquatic',   name: '甩尾加速冲刺',   blendSec: 0.12, params: { spdMul: 2.4, tailFreq: 15.0 } },
  surface_breach:  { rig: 'fish_aquatic',   name: '水面轻跃',       blendSec: 0.10, params: { jumpH: 0.16, dur: 0.75 } },
  gill_flutter:    { rig: 'cave_amphibian_bat', name: '鳃羽颤动',   blendSec: 0.28, params: { gillAmp: 0.12 } },
  hang_sway:       { rig: 'cave_amphibian_bat', name: '倒挂展翼',   blendSec: 0.30, params: { swayAmp: 0.08, stretchAngle: 0.65 } },
  flutter_loop:    { rig: 'insect_flock',   name: '扑翼绕飞',       blendSec: 0.22, params: { flapFreq: 16.4 } },
  land_rest:       { rig: 'insect_flock',   name: '落花开合双翅',   blendSec: 0.22, params: { restSec: 2.8 } }
};

// 【全场景小动物维护总表 1:1 代码绑定 · DIORAMA_WILDLIFE_TABLE (对应 wildlife_master_table.md 16组)】
window.DIORAMA_WILDLIFE_TABLE = {
  rabbit_daifuku: {
    id: 'rabbit_daifuku', name: '大福', species: 'rabbit',
    variant: { furColor: 0xf6f0e4, bellyColor: 0xffffff, spotColor: null, earStyle: 'upright', scale: 1.02 },
    zone: 'schoolyard', groundY: 0.08, homePos: [22.25, 8.32],
    waypoints: [[22.25, 8.32], [22.55, 6.85], [21.85, 5.45], [22.85, 7.65]],
    obstacles: [[21.05, 8.35, 1.05], [22.65, 3.25, 1.15], [23.65, 6.20, 0.72], [23.85, 8.95, 0.65]],
    shelterPos: [21.05, 0.72, 8.35], shelterDoorPos: [22.10, 8.35],
    actions: ['crouch_hop', 'stand_alert', 'groom_face', 'forage_nibble', 'loaf_nap', 'flee_dash'],
    triggers: { randomWeights: { forage_nibble: 0.35, crouch_hop: 0.30, stand_alert: 0.15, groom_face: 0.10, loaf_nap: 0.10 }, fleeRadius: 2.6, toastMsg: '奶油白立耳小兔「大福」立起身子打量了一下你，随后轻快地蹦向银杏树下！' }
  },
  rabbit_kuri: {
    id: 'rabbit_kuri', name: '栗子', species: 'rabbit',
    variant: { furColor: 0xc89a6e, bellyColor: 0xf2e4d0, spotColor: null, earStyle: 'lop', scale: 0.98 },
    zone: 'schoolyard', groundY: 0.08, homePos: [23.35, 4.95],
    waypoints: [[23.35, 4.95], [24.25, 4.35], [23.15, 2.05], [24.55, 6.25]],
    obstacles: [[21.05, 8.35, 1.05], [22.65, 3.25, 1.15], [23.65, 6.20, 0.72], [23.85, 8.95, 0.65]],
    shelterPos: [21.05, 0.72, 8.35], shelterDoorPos: [22.10, 8.35],
    actions: ['crouch_hop', 'stand_alert', 'groom_face', 'forage_nibble', 'loaf_nap', 'flee_dash'],
    triggers: { randomWeights: { forage_nibble: 0.30, loaf_nap: 0.22, crouch_hop: 0.22, groom_face: 0.16, stand_alert: 0.10 }, fleeRadius: 2.6, toastMsg: '浅棕垂耳小兔「栗子」用小前爪抹了抹软萌长垂耳，在银杏落叶堆里轻嗅着！' }
  },
  rabbit_goma: {
    id: 'rabbit_goma', name: '芝麻', species: 'rabbit',
    variant: { furColor: 0xf0ece4, bellyColor: 0xfaf7f2, spotColor: 0x6c6a66, earStyle: 'upright', scale: 0.94 },
    zone: 'schoolyard', groundY: 0.08, homePos: [24.75, 9.55],
    waypoints: [[24.75, 9.55], [25.65, 8.20], [24.85, 7.15], [23.05, 9.85]],
    obstacles: [[21.05, 8.35, 1.05], [22.65, 3.25, 1.15], [23.65, 6.20, 0.72], [23.85, 8.95, 0.65]],
    shelterPos: [21.05, 0.72, 8.35], shelterDoorPos: [22.10, 8.35],
    actions: ['crouch_hop', 'stand_alert', 'groom_face', 'forage_nibble', 'loaf_nap', 'flee_dash'],
    triggers: { randomWeights: { crouch_hop: 0.38, stand_alert: 0.24, forage_nibble: 0.22, groom_face: 0.10, loaf_nap: 0.06 }, fleeRadius: 3.0, toastMsg: '灰白花斑小兔「芝麻」机警地后腿直立张望一圈，沿着石板小径轻快地蹦开了！' }
  },
  cat_calico:             { id: 'cat_calico', name: '三花猫', species: 'cat', zone: 'west_street', count: 1, actions: ['sit_tail', 'groom_paw', 'stretch_bow', 'curl_sleep', 'walk_trot', 'pet_rub'] },
  cat_ginger:             { id: 'cat_ginger', name: '公园橘猫', species: 'cat', zone: 'southwest_park', count: 1, actions: ['sit_tail', 'groom_paw', 'stretch_bow', 'curl_sleep', 'walk_trot', 'pet_rub'] },
  fox_shrine:             { id: 'fox_shrine', name: '神社小狐狸', species: 'fox', zone: 'west_shrine', count: 1, actions: ['walk_trot', 'sit_tail', 'tilt_listen', 'pounce_play', 'curl_sleep', 'pet_rub'] },
  sparrow_wire_flock:     { id: 'sparrow_wire_flock', name: '电线麻雀群', species: 'sparrow', zone: 'mid_street', count: 4, actions: ['perch_bob', 'wire_hop', 'preen_wing', 'tail_flick', 'scatter_fly', 'zapped_fall'] },
  sparrow_hero:           { id: 'sparrow_hero', name: '主角大麻雀', species: 'sparrow', zone: 'mid_street', count: 1, actions: ['glide_arrive', 'perch_bob', 'preen_wing', 'scare_depart'] },
  egret_meadow:           { id: 'egret_meadow', name: '湿地白鹭', species: 'egret', zone: 'mid_meadow', count: 1, actions: ['stalk_walk', 'one_leg_rest', 'strike_peck', 'wing_preen'] },
  egret_river:            { id: 'egret_river', name: '沙洲白鹭', species: 'egret', zone: 'north_river', count: 1, actions: ['stalk_walk', 'one_leg_rest', 'strike_peck', 'soar_circle'] },
  duck_mallard_flock:     { id: 'duck_mallard_flock', name: '绿头鸭群', species: 'duck', zone: 'north_river', count: 3, actions: ['swim_glide', 'dabble_dive', 'wing_flap_shake', 'preen_back', 'waddle_walk'] },
  kingfisher_post:        { id: 'kingfisher_post', name: '木桩翠鸟', species: 'kingfisher', zone: 'north_river', count: 1, actions: ['perch_bob', 'hover_scan', 'arrow_dive', 'tail_flick'] },
  fish_surface_schools:   { id: 'fish_surface_schools', name: '地表鱼群', species: 'fish', zone: 'surface_waters', count: 19, actions: ['cruise_swim', 'hover_pause', 'burst_dart', 'surface_breach'] },
  fish_underground_glow:  { id: 'fish_underground_glow', name: '地下发光鱼群', species: 'fish', zone: 'underground_waters', count: 10, actions: ['cruise_swim', 'hover_pause'] },
  cave_salamander_bats:   { id: 'cave_salamander_bats', name: '溶洞蝾螈与蝙蝠', species: 'amphibian_bat', zone: 'underground_cave', count: 4, actions: ['gill_flutter', 'hang_sway'] },
  insects_and_dusk_flock: { id: 'insects_and_dusk_flock', name: '蝴蝶/蜻蜓/萤火虫/归鸟', species: 'insect_flock', zone: 'all_sky_meadow', count: 11, actions: ['flutter_loop', 'land_rest'] }
};

window.DioramaWildlifeKit = (() => {
  const SPEC = Object.freeze({
    version: '2.0',
    tables: ['wildlife_master_table.md', 'wildlife_action_library.md', 'wildlife_asset_spec.md'],
    poseBlending: '平滑骨骼姿态插值 (0.12s ~ 0.30s)，禁止瞬间切帧',
    priority: ['P0 玩家交互/惊扰', 'P1 天气与昼夜避难', 'P2 地形水位联动', 'P3 加权随机动作库']
  });
  const registry = [];
  const interactables = [];

  function pickWeighted(weights) {
    const entries = Object.entries(weights || { forage_nibble: 0.4, crouch_hop: 0.3, stand_alert: 0.3 });
    let total = 0;
    for (const [, w] of entries) total += w;
    let r = Math.random() * total;
    for (const [k, w] of entries) { r -= w; if (r <= 0) return k; }
    return entries[0][0];
  }

  function registerExisting(id, meta) {
    if (registry.some(r => r.id === id)) return;
    registry.push({ id, species: meta.species || 'unknown', zone: meta.zone || 'scene', count: meta.count || 1, managedBy: meta.managedBy || 'table', specCompliant: true });
  }

  function isShelterWeather() {
    const w = (typeof WeatherSystem !== 'undefined' && WeatherSystem.current) ? WeatherSystem.current : 'clear';
    const hr = (typeof TimeSystem !== 'undefined' && typeof TimeSystem.hour === 'number') ? TimeSystem.hour : 14;
    return (w === 'rain' || w === 'storm' || w === 'sunshower' || w === 'snow' || hr >= 19.2 || hr < 5.5);
  }

  function createRabbit(parent, cfg) {
    const v = cfg.variant || {};
    const trig = cfg.triggers || {};
    const id = cfg.id || 'rabbit';
    const name = cfg.name || '小兔子';
    const furColor = v.furColor ?? cfg.furColor ?? 0xf4eee2;
    const bellyColor = v.bellyColor ?? cfg.bellyColor ?? 0xfbf8f2;
    const spotColor = v.spotColor ?? cfg.spotColor ?? null;
    const earInnerColor = v.earInnerColor ?? 0xe8b5b2;
    const earStyle = v.earStyle ?? cfg.earStyle ?? 'upright';
    const scale = v.scale ?? cfg.scale ?? 1.0;
    const groundY = cfg.groundY ?? 0.08;
    const homePos = cfg.homePos || [22.2, 8.3];
    const shelterPos = cfg.shelterPos || [21.05, 0.72, 8.35];
    const shelterDoorPos = cfg.shelterDoorPos || [22.10, 8.35];
    const waypoints = cfg.waypoints || [[22.2, 8.3], [23.2, 6.8], [22.6, 5.2]];
    const obstacles = cfg.obstacles || [];
    const randomWeights = trig.randomWeights || { forage_nibble: 0.35, crouch_hop: 0.30, stand_alert: 0.15, groom_face: 0.10, loaf_nap: 0.10 };
    const fleeRadius = trig.fleeRadius || 2.6;
    const toastMsg = trig.toastMsg || '小兔子竖起耳朵打量着你！';

    const furMat = toon(furColor), bellyMat = toon(bellyColor), innerEarMat = toon(earInnerColor);
    const eyeMat = toon(0x1f1918), noseMat = toon(0xd98a88), spotMat = spotColor ? toon(spotColor) : null;

    const root = group(parent, homePos[0], groundY, homePos[1], `小动物_${name}`);
    const bodyPivot = group(root, 0, 0, 0);
    bodyPivot.scale.setScalar(scale);

    // 双段圆润躯干 + 白腹 + 花斑
    ellipsoid(bodyPivot, furMat, 0, 0.145, -0.045, 0.125, 0.112, 0.155);
    ellipsoid(bodyPivot, furMat, 0, 0.165,  0.075, 0.098, 0.096, 0.105);
    ellipsoid(bodyPivot, bellyMat, 0, 0.115, 0.01, 0.095, 0.072, 0.135);
    if (spotMat) {
      ellipsoid(bodyPivot, spotMat,  0.075, 0.185, -0.05, 0.062, 0.055, 0.075);
      ellipsoid(bodyPivot, spotMat, -0.068, 0.155,  0.03, 0.055, 0.048, 0.062);
    }
    const tailPivot = group(bodyPivot, 0, 0.135, -0.185);
    ellipsoid(tailPivot, bellyMat, 0, 0.01, -0.03, 0.055, 0.055, 0.055);

    const headPivot = group(bodyPivot, 0, 0.235, 0.135);
    ellipsoid(headPivot, furMat, 0, 0.015, 0.035, 0.082, 0.076, 0.095);
    ellipsoid(headPivot, bellyMat, 0, -0.008, 0.095, 0.046, 0.036, 0.042);
    ellipsoid(headPivot, noseMat, 0, 0.004, 0.132, 0.014, 0.011, 0.012);
    if (spotMat) ellipsoid(headPivot, spotMat, -0.042, 0.042, 0.03, 0.045, 0.038, 0.048);
    for (const sx of [-1, 1]) {
      ellipsoid(headPivot, eyeMat, sx * 0.058, 0.028, 0.088, 0.015, 0.017, 0.013);
      ellipsoid(headPivot, M.cream, sx * 0.062, 0.034, 0.097, 0.005, 0.005, 0.005);
    }

    const earPivots = [];
    for (const sx of [-1, 1]) {
      const ep = group(headPivot, sx * 0.036, 0.072, 0.012);
      if (earStyle === 'lop') {
        ep.rotation.set(0.18, sx * 0.12, sx * -2.25);
        ellipsoid(ep, spotMat || furMat, 0, 0.078, 0, 0.025, 0.092, 0.016);
        ellipsoid(ep, innerEarMat, 0, 0.075, 0.008, 0.015, 0.068, 0.008);
      } else {
        ep.rotation.set(-0.22, sx * 0.18, sx * -0.18);
        ellipsoid(ep, spotMat || furMat, 0, 0.085, 0, 0.023, 0.096, 0.015);
        ellipsoid(ep, innerEarMat, 0, 0.082, 0.007, 0.013, 0.072, 0.008);
      }
      earPivots.push({ p: ep, sx, baseRx: ep.rotation.x, baseRz: ep.rotation.z });
    }

    const frontLegs = [], backLegs = [];
    for (const sx of [-1, 1]) {
      const fl = group(bodyPivot, sx * 0.056, 0.095, 0.095);
      ellipsoid(fl, bellyMat, 0, -0.048, 0.012, 0.024, 0.052, 0.028);
      ellipsoid(fl, bellyMat, 0, -0.084, 0.026, 0.024, 0.016, 0.034);
      frontLegs.push(fl);
      const bl = group(bodyPivot, sx * 0.088, 0.095, -0.072);
      ellipsoid(bl, furMat, 0, -0.015, 0.0, 0.044, 0.068, 0.064);
      ellipsoid(bl, bellyMat, 0, -0.078, 0.038, 0.028, 0.019, 0.064);
      backLegs.push(bl);
    }

    const st = {
      id, name, root, bodyPivot, headPivot, tailPivot, earPivots,
      action: 'forage_nibble', timer: 1.5 + Math.random() * 2.0, wpIdx: 0,
      curX: homePos[0], curY: groundY, curZ: homePos[1],
      tgtX: homePos[0], tgtZ: homePos[1], yaw: Math.random() * TAU,
      hopPhase: 0, inShelter: false, shelterGo: false, seed: Math.random() * 100,
      // Pose Blender 当前混合姿态
      pose: { bodyRx: 0, bodySx: 1, bodySy: 1, bodySz: 1, bodyY: 0, headRx: 0, headRy: 0, headRz: 0, flRxL: 0, flRxR: 0, flRzL: 0, flRzR: 0, blRx: 0, earAddRx: 0 }
    };

    function pickNextTarget() {
      st.wpIdx = (st.wpIdx + 1) % waypoints.length;
      const wp = waypoints[st.wpIdx];
      st.tgtX = wp[0] + (Math.random() - 0.5) * 0.50;
      st.tgtZ = wp[1] + (Math.random() - 0.5) * 0.50;
    }

    function nudgeObstacles(nx, nz) {
      for (const [ox, oz, rad] of obstacles) {
        const dx = nx - ox, dz = nz - oz, d = Math.hypot(dx, dz);
        if (d < rad && d > 0.001) { nx = ox + (dx / d) * rad; nz = oz + (dz / d) * rad; }
      }
      return [nx, nz];
    }

    function switchAction(nextAct, dur) {
      st.action = nextAct;
      st.timer = dur;
      if (nextAct === 'crouch_hop') { st.hopPhase = 0; pickNextTarget(); }
    }

    let lastT = 0;
    animators.push((t) => {
      const dt = Math.min(0.05, Math.max(0.001, t - lastT));
      lastT = t;
      const shelterNow = isShelterWeather();
      // [P0] 概览相机靠近惊扰（静态概览内核：无角色移动）
      const camNow = (typeof camera !== 'undefined' && camera && camera.position) ? camera : null;
      if (camNow && !st.inShelter && st.action !== 'flee_dash') {
        if (Math.hypot(camNow.position.x - st.curX, camNow.position.z - st.curZ) < fleeRadius * 0.35) {
          st.tgtX = shelterDoorPos[0]; st.tgtZ = shelterDoorPos[1];
          switchAction('flee_dash', 2.4);
        }
      }

      // [P1] 天气/夜晚避难
      if (shelterNow) {
        if (!st.inShelter) {
          st.shelterGo = true;
          st.tgtX = shelterDoorPos[0]; st.tgtZ = shelterDoorPos[1];
          if (Math.hypot(shelterDoorPos[0] - st.curX, shelterDoorPos[1] - st.curZ) < 0.45) {
            st.inShelter = true; st.shelterGo = false;
            const slotOff = (registry.filter(r => r.species === 'rabbit').indexOf(regEntry)) * 0.24 - 0.24;
            st.curX = shelterPos[0] + slotOff * 0.65;
            st.curY = shelterPos[1];
            st.curZ = shelterPos[2] + slotOff * 0.85;
            st.yaw = Math.PI * 0.5;
            st.action = 'loaf_nap';
          }
        }
      } else if (st.inShelter) {
        st.inShelter = false; st.shelterGo = false;
        st.curX = shelterDoorPos[0]; st.curY = groundY; st.curZ = shelterDoorPos[1];
        switchAction('crouch_hop', 3.5);
      }

      // 目标姿态变量
      let tBodyRx = 0, tBodySx = 1, tBodySy = 1, tBodySz = 1, tBodyY = 0;
      let tHeadRx = 0, tHeadRy = 0, tHeadRz = 0;
      let tFlRxL = 0, tFlRxR = 0, tFlRzL = 0, tFlRzR = 0, tBlRx = 0, tEarAddRx = 0;
      let hopLift = 0;

      if (st.inShelter) {
        // 兔笼内蜷团打盹
        tBodySx = 1.08; tBodySy = 0.86 + Math.sin(t * 2.2 + st.seed) * 0.025; tBodySz = 0.94;
        tBodyY = -0.02; tHeadRx = 0.22; tHeadRy = Math.sin(t * 0.8 + st.seed) * 0.10;
        tEarAddRx = -0.62;
      } else if (st.shelterGo || st.action === 'crouch_hop' || st.action === 'flee_dash') {
        const isFlee = (st.action === 'flee_dash');
        const dx = st.tgtX - st.curX, dz = st.tgtZ - st.curZ, dist = Math.hypot(dx, dz);
        if (dist < 0.22 && !st.shelterGo) {
          switchAction(pickWeighted(randomWeights), 2.2 + Math.random() * 2.4);
        } else {
          const desiredYaw = Math.atan2(dx, dz);
          let diff = desiredYaw - st.yaw;
          while (diff > Math.PI) diff -= TAU; while (diff < -Math.PI) diff += TAU;
          st.yaw += diff * Math.min(1, dt * 9.0);

          const freq = isFlee ? 6.8 : 4.2;
          st.hopPhase += dt * freq;
          const cyc = st.hopPhase % 1;
          // 三段式真实兔跳：0~0.22 蓄力下蹲 -> 0.22~0.72 伸展腾空 -> 0.72~1.0 前爪缓冲
          if (cyc < 0.22) {
            const p = cyc / 0.22;
            tBodySx = 1.08; tBodySy = 0.84; tBodySz = 0.92; tBodyY = -0.025 * p;
            tBodyRx = 0.14 * p; tBlRx = -0.35 * p; tHeadRx = -0.10;
          } else if (cyc < 0.72) {
            const u = (cyc - 0.22) / 0.50;
            const air = Math.sin(u * Math.PI);
            const stepSpd = isFlee ? 2.25 : 1.15;
            const stepDist = Math.min(dist, stepSpd * dt * (0.7 + 0.8 * air));
            const [nx, nz] = nudgeObstacles(st.curX + Math.sin(st.yaw) * stepDist, st.curZ + Math.cos(st.yaw) * stepDist);
            st.curX = nx; st.curZ = nz; st.curY = groundY;
            hopLift = air * (isFlee ? 0.24 : 0.17);
            tBodyRx = -Math.cos(u * Math.PI) * 0.34;
            tBodySx = 0.92; tBodySy = 0.96; tBodySz = 1.14; // 腾空拉长！
            tFlRxL = -0.65 * air; tFlRxR = -0.65 * air;
            tBlRx = 1.05 * air;   // 后腿向后大幅蹬直！
            tEarAddRx = isFlee ? -0.58 : -0.25 * air;
          } else {
            const u = (cyc - 0.72) / 0.28;
            tBodySx = 1.05; tBodySy = 0.89 + 0.11 * u; tBodySz = 0.96;
            tBodyRx = 0.12 * (1 - u); tFlRxL = 0.18 * (1 - u); tFlRxR = 0.18 * (1 - u);
          }
        }
      } else {
        st.timer -= dt;
        if (st.action === 'stand_alert') {
          // 后腿直立张望！
          tBodyRx = -0.66; tBodyY = 0.055; tBodySy = 1.04;
          tFlRxL = 0.85; tFlRxR = 0.85; tFlRzL = -0.22; tFlRzR = 0.22; // 前爪乖巧蜷收胸前
          tBlRx = 0.45;
          tHeadRx = 0.52;
          tHeadRy = Math.sin(t * 1.8 + st.seed) * 0.52;
          tHeadRz = Math.sin(t * 3.1 + st.seed) * 0.10;
          tEarAddRx = 0.18;
        } else if (st.action === 'groom_face') {
          // 坐立前爪交替洗脸抹耳！
          tBodyRx = -0.32; tBodyY = 0.025;
          const wipe = Math.sin(t * 12.5 + st.seed);
          tFlRxL = -0.95 + wipe * 0.36; tFlRxR = -0.95 - wipe * 0.36;
          tFlRzL = -0.28; tFlRzR = 0.28;
          tHeadRx = 0.48 + Math.sin(t * 6.2 + st.seed) * 0.12;
          tHeadRz = Math.sin(t * 3.5 + st.seed) * 0.18;
          tEarAddRx = -0.22 + Math.abs(wipe) * 0.22;
        } else if (st.action === 'loaf_nap') {
          // 面包卷/母鸡蹲打盹
          tBodySx = 1.10; tBodySy = 0.84 + Math.sin(t * 2.0 + st.seed) * 0.025; tBodySz = 0.94;
          tBodyY = -0.022; tHeadRx = 0.18; tHeadRy = Math.sin(t * 0.7 + st.seed) * 0.08;
          tEarAddRx = -0.58;
        } else {
          // forage_nibble：低头轻啃 + 间歇快速抬头扫视
          const glance = Math.sin(t * 1.3 + st.seed) > 0.78;
          tBodyRx = glance ? -0.08 : 0.14;
          tHeadRx = glance ? -0.10 : (0.50 + Math.sin(t * 10.5 + st.seed) * 0.065);
          tHeadRy = glance ? Math.sin(t * 5.0) * 0.38 : Math.sin(t * 1.6 + st.seed) * 0.14;
        }
        if (st.timer <= 0) {
          let next = pickWeighted(randomWeights);
          if (next === st.action && Math.random() < 0.65) next = 'crouch_hop';
          switchAction(next, next === 'crouch_hop' ? 4.2 : (2.2 + Math.random() * 2.6));
        }
      }

      // Pose Blending 平滑姿态插值
      const clipDef = window.DIORAMA_ACTION_LIBRARY[st.action] || { blendSec: 0.20 };
      const alpha = Math.min(1, dt / Math.max(0.06, clipDef.blendSec || 0.20));
      const p = st.pose;
      p.bodyRx = mix(p.bodyRx, tBodyRx, alpha);
      p.bodySx = mix(p.bodySx, tBodySx, alpha);
      p.bodySy = mix(p.bodySy, tBodySy, alpha);
      p.bodySz = mix(p.bodySz, tBodySz, alpha);
      p.bodyY  = mix(p.bodyY,  tBodyY,  alpha);
      p.headRx = mix(p.headRx, tHeadRx, alpha);
      p.headRy = mix(p.headRy, tHeadRy, alpha);
      p.headRz = mix(p.headRz, tHeadRz, alpha);
      p.flRxL  = mix(p.flRxL,  tFlRxL,  alpha);
      p.flRxR  = mix(p.flRxR,  tFlRxR,  alpha);
      p.flRzL  = mix(p.flRzL,  tFlRzL,  alpha);
      p.flRzR  = mix(p.flRzR,  tFlRzR,  alpha);
      p.blRx   = mix(p.blRx,   tBlRx,   alpha);
      p.earAddRx = mix(p.earAddRx, tEarAddRx, alpha);

      bodyPivot.rotation.x = p.bodyRx;
      bodyPivot.scale.set(scale * p.bodySx, scale * p.bodySy, scale * p.bodySz);
      bodyPivot.position.y = p.bodyY;
      headPivot.rotation.set(p.headRx, p.headRy, p.headRz);
      frontLegs[0].rotation.set(p.flRxL, 0, p.flRzL);
      frontLegs[1].rotation.set(p.flRxR, 0, p.flRzR);
      backLegs[0].rotation.x = p.blRx;
      backLegs[1].rotation.x = p.blRx;

      for (const e of earPivots) {
        const earWiggle = Math.sin(t * 3.4 + st.seed + e.sx) * 0.07 + hopLift * 0.85;
        e.p.rotation.x = e.baseRx + p.earAddRx - earWiggle * 0.45;
        e.p.rotation.z = e.baseRz + e.sx * earWiggle * 0.38;
      }
      tailPivot.rotation.x = Math.sin(t * 6.0 + st.seed) * 0.12 + hopLift * 0.6;
      root.position.set(st.curX, st.curY + hopLift, st.curZ);
      root.rotation.y = st.yaw;
    });

    const regEntry = { id, name, species: 'rabbit', earStyle, zone: cfg.zone || 'schoolyard', count: 1, managedBy: 'DioramaWildlifeKit', specCompliant: true, root, state: st };
    registry.push(regEntry);

    const onInteract = () => {
      if (!st.inShelter) {
        switchAction('stand_alert', 1.45);
      }
      if (typeof InteractionSystem !== 'undefined') InteractionSystem.showToast(toastMsg, 3200);
    };
    interactables.push({ root, label: `[E] 轻抚小兔子「${name}」`, radius: 1.15, fpRadius: 2.8, run: onInteract });
    return regEntry;
  }

  return {
    SPEC,
    registry,
    registerExisting,
    createRabbit,
    findFP(fp, p, face) {
      for (const it of interactables) {
        if (Math.abs(it.root.position.y - fp.y) > 1.35) continue;
        if (p.distanceTo(it.root.position) < it.fpRadius && face(it.root.position.x, it.root.position.y + 0.18, it.root.position.z, 0.92)) {
          return { label: it.label, run: it.run };
        }
      }
      return null;
    },
    handleClick(pt) {
      for (const it of interactables) {
        if (pt.distanceTo(it.root.position) < it.radius) { it.run(); return true; }
      }
      return false;
    }
  };
})();

window.DioramaStandards = Object.freeze({
  water: window.DioramaWaterSpec,
  wildlife: window.DioramaWildlifeKit,
  wildlifeTable: window.DIORAMA_WILDLIFE_TABLE,
  actionLibrary: window.DIORAMA_ACTION_LIBRARY
});
