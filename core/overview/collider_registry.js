/**
 * core/overview/collider_registry.js — Overview Layer: Unified Static Collider Registry
 * =============================================================================
 * SINGLE unified static collider volume registry for ALL bundles (Prop Studio / World /
 * Split previews), 100% static (ZERO dynamic rigid bodies, ZERO KCC):
 *   - buildStaticColliders(): scans architectural meshes (skips propSource subtrees,
 *     transparent/foliage/thin floor meshes) + drains zone-registered boxes
 *     (HikarizakaZoneAPI._drainStaticBoxes)
 *   - Collects ALL HKProps authored multi-primitive userData.colliders via
 *     window.__HIKARI_PROP_COLLIDER_ROOTS (live-synced to animated door/flap/swing-seat)
 *   - [B] key / button toggles color-coded wireframe overlay:
 *       architectural static boxes (sky blue)
 *       HKProps multi-primitive colliders (tight cyan/amber via buildColliderDebugGroup)
 *       optional animal HK.Collide obstacles (green)
 *   - Exposes window.HKColliderRegistry + window.HKRuntime.colliderRegistry
 *   - Exposes read-only static compat facade:
 *       window.Physics3D = { staticBoxes, bodies: [], buildStaticColliders,
 *                            getFloorHeight, getFloorNormal }
 *     so wildlife_engine.js & zones 05-07 work with zero errors.
 */
(function installHKColliderRegistry() {
  'use strict';

  const TT = (typeof T !== 'undefined') ? T : (window.THREE || (window.DioramaThree && window.DioramaThree.THREE));
  if (!TT) return;
  const HKRuntime = (window.HKRuntime = window.HKRuntime || {});
  const _isStudio = !!(window.HIKARI_STAGE_CONFIG && window.HIKARI_STAGE_CONFIG.kind === 'studio');

  // ---------------------------------------------------------------------------
  // Authored architectural static boxes (retained verbatim from previous kernel)
  // ---------------------------------------------------------------------------
  const staticBoxes = [
    { x0: -6.22, x1:  1.58, y0: 0.0, y1: 7.6, z0: -6.25, z1: -5.88 },
    { x0: -6.22, x1: -5.85, y0: 0.0, y1: 7.6, z0: -6.25, z1:  1.32 },
    { x0:  1.22, x1:  1.55, y0: 0.0, y1: 4.35, z0: -6.20, z1: -3.90 },
    { x0:  1.22, x1:  1.55, y0: 4.35, y1: 7.4, z0: -6.20, z1: -5.42 },
    { x0: -3.65, x1: -2.20, y0: 0.0, y1: 7.6, z0: -3.85, z1: -2.35 },
    { x0:  7.78, x1: 13.72, y0: 0.0, y1: 6.3, z0: -6.24, z1: -5.92 },
    { x0: 13.42, x1: 13.72, y0: 0.0, y1: 6.3, z0: -6.24, z1:  1.20 },
    { x0:  7.78, x1:  8.08, y0: 0.0, y1: 4.35, z0: -6.24, z1:  1.15 },
    { x0:  7.78, x1:  8.08, y0: 4.35, y1: 6.3, z0: -6.24, z1: -5.36 },
    { x0:  7.78, x1:  8.08, y0: 4.35, y1: 6.3, z0: -3.92, z1:  0.05 },
    { x0: -5.58, x1: -3.22, y0: 0.0, y1: 1.5, z0:  4.22, z1:  5.72 }, // 旧红车
    // （自动贩卖机已接入 HKProps v3.1 动态碰撞体，不再硬编码旧方块）
    { x0: 15.20, x1: 18.60, y0: 0.0, y1: 1.8, z0:  4.65, z1:  8.65 }, // 坠落残桥
    { x0: -7.25, x1: 19.50, y0: -4.4, y1: -0.8, z0: 7.42, z1: 7.85 }, // 地铁背墙
    { x0: -6.82, x1: -5.42, y0: -3.9, y1: -1.5, z0: 15.10, z1: 15.32 },
    { x0: -4.12, x1: -1.68, y0: -3.9, y1: -1.5, z0: 15.10, z1: 15.32 },
    { x0: -0.38, x1:  1.02, y0: -3.9, y1: -1.5, z0: 15.10, z1: 15.32 },
    { x0: -6.82, x1: -5.42, y0: -3.9, y1: -1.5, z0: 17.28, z1: 17.50 },
    { x0: -4.12, x1: -1.68, y0: -3.9, y1: -1.5, z0: 17.28, z1: 17.50 },
    { x0: -0.38, x1:  1.02, y0: -3.9, y1: -1.5, z0: 17.28, z1: 17.50 },
    { x0:  0.88, x1:  1.12, y0: -3.9, y1: -1.5, z0: 15.10, z1: 17.50 },
    // 第1节车厢西端与贯通幌门洞左右门垛（中间 z: 15.74..16.86 彻底留空通行！）
    { x0: -6.88, x1: -6.68, y0: -3.9, y1: -1.5, z0: 15.10, z1: 15.72 },
    { x0: -6.88, x1: -6.68, y0: -3.9, y1: -1.5, z0: 16.88, z1: 17.50 },
    { x0: -7.56, x1: -6.76, y0: -3.9, y1: -1.5, z0: 15.10, z1: 15.62 },
    { x0: -7.56, x1: -6.76, y0: -3.9, y1: -1.5, z0: 16.98, z1: 17.50 },
    { x0: -0.52, x1:  0.10, y0: -4.4, y1: -1.2, z0: -7.25, z1:  1.55 },
    { x0: -7.25, x1:  0.10, y0: -4.4, y1: -1.2, z0:  1.18, z1:  1.60 },
    { x0: -3.72, x1: -2.58, y0: -4.4, y1: -1.2, z0: -3.68, z1: -2.52 },
    { x0:  7.88, x1:  8.22, y0: -4.4, y1: -0.8, z0: -7.25, z1:  1.20 },
    { x0: 13.38, x1: 13.70, y0: -4.4, y1: -0.8, z0: -7.25, z1:  1.20 },
    { x0:  7.88, x1: 13.70, y0: -4.4, y1: -0.8, z0:  0.88, z1:  1.22 },
    // 原建筑「みずき商店」固定家具：冷菓冰柜、2F钢琴、门口货箱（1F双货架与2F旧沙发已升级为 HKProps v3.2 显式多原语碰撞，移除旧空气墙！）
    { x0: -3.85, x1: -2.52, y0: 0.2, y1: 1.25, z0: -0.22, z1:  0.60 }, // 1F 冷菓冰柜
    { x0: -4.25, x1: -2.82, y0: 2.5, y1: 3.95, z0: -1.80, z1: -0.96 }, // 2F 旧钢琴
    { x0: -5.95, x1: -4.20, y0: 0.2, y1: 1.20, z0:  1.15, z1:  2.25 }, // 店门口货箱与蔬菜架
    // 东侧纯喫茶 1F 吧台与后墙柜薄背板（正面敞开，让随机刷新的酒水/罐装饮料全部可瞄准拾取！）
    { x0:  9.08, x1: 12.28, y0: 0.15, y1: 1.45, z0: -2.06, z1: -1.24 }, // 1F L型吧台横段
    { x0: 11.58, x1: 12.28, y0: 0.15, y1: 1.45, z0: -3.28, z1: -1.85 }, // 1F L型吧台竖段
    { x0:  8.12, x1: 10.68, y0: 0.15, y1: 2.05, z0: -5.95, z1: -5.54 }, // 1F 后墙咖啡柜薄背板（前架敞开可拾取）
    // （楼梯禁物改由 Physics3D.stairNoPropBoxes 专拦动态刚体，彻底撤除挡住楼梯下方的地面大蓝盒！）
    // 公园围墙、电话亭、滑梯与地铁入口护墙/通风井
    { x0: -6.95, x1: -3.88, y0: 0.0, y1: 0.95, z0:  9.00, z1:  9.30 },
    { x0: -0.28, x1:  2.98, y0: 0.0, y1: 0.95, z0:  9.00, z1:  9.30 },
    { x0: -7.05, x1: -6.78, y0: 0.0, y1: 0.95, z0:  9.10, z1: 14.10 },
    // （电话亭已升级为 HKProps v3.1 真中空 3 面薄墙 + 动态开门碰撞，严禁再放实心方块堵死入口！）
    // [HKProps Single Source of Truth] 04_south_park_subway 滑梯已由 HKProps.buildParkSlide 10 原语碰撞体接管
    { x0:  4.22, x1:  9.00, y0: 0.0, y1: 1.10, z0:  8.38, z1:  8.66 }, // 地铁口北矮墙
    { x0:  4.22, x1:  9.00, y0: 0.0, y1: 1.10, z0: 11.14, z1: 11.42 }, // 地铁口南矮墙
    { x0:  8.76, x1:  9.06, y0: 0.0, y1: 1.10, z0:  8.40, z1: 11.40 }, // 地铁口东矮墙
    { x0:  5.05, x1:  8.55, y0: 0.0, y1: 1.10, z0: 13.85, z1: 15.75 }, // 地铁通风井
    // 地铁地下检票护栏、关闭的红色闸机（仅留第 2 通道 x: 11.50..12.18 自动开门通行！）、站务亭、立柱与长椅
    { x0: -7.20, x1:  8.60, y0: -3.4, y1: -2.1, z0: 11.34, z1: 11.56 }, // 检票西护栏
    { x0:  9.00, x1: 10.30, y0: -3.4, y1: -1.4, z0: 10.74, z1: 12.16 }, // 站务亭
    { x0: 10.72, x1: 11.50, y0: -3.4, y1: -2.1, z0: 10.80, z1: 12.10 }, // 关闭的 1 号红闸机！
    { x0: 12.18, x1: 13.78, y0: -3.4, y1: -2.1, z0: 10.80, z1: 12.10 }, // 关闭的 3、4 号红闸机！
    { x0: 13.85, x1: 19.45, y0: -3.4, y1: -2.1, z0: 11.34, z1: 11.56 }, // 检票东护栏
    { x0:  9.80, x1: 12.30, y0: -3.4, y1: -1.8, z0:  7.80, z1:  8.32 }, // 自动售票机
    { x0: -5.75, x1: -5.25, y0: -3.4, y1: -0.8, z0: 12.30, z1: 12.80 },
    { x0: -1.85, x1: -1.35, y0: -3.4, y1: -0.8, z0: 12.30, z1: 12.80 },
    { x0:  2.05, x1:  2.55, y0: -3.4, y1: -0.8, z0: 12.30, z1: 12.80 },
    { x0:  5.95, x1:  6.45, y0: -3.4, y1: -0.8, z0: 12.30, z1: 12.80 },
    { x0:  9.85, x1: 10.35, y0: -3.4, y1: -0.8, z0: 12.30, z1: 12.80 },
    { x0: 13.75, x1: 14.25, y0: -3.4, y1: -0.8, z0: 12.30, z1: 12.80 },
    { x0: 17.65, x1: 18.15, y0: -3.4, y1: -0.8, z0: 12.30, z1: 12.80 },
    // （02_east_shops 地下室工作台与橡木酒桶已升级为 HKProps v3.2 显式多原语碰撞，移除旧硬编码块！）
    // [v3.3 贴合阶梯斜板碰撞体] 原建筑与东楼全部楼梯均仅包裹阶梯斜板厚度，彻底释放楼梯下方净空通行空间！
    { x0:  0.40, x1:  1.34, y0: 0.34, y1: 1.05, z0: -4.15, z1: -3.20 }, // 原1F->2F楼梯低段实体
    { x0:  0.40, x1:  1.34, y0: 0.95, y1: 1.75, z0: -5.10, z1: -4.15 }, // 原1F->2F楼梯中段斜板
    { x0:  0.40, x1:  1.34, y0: 1.65, y1: 2.55, z0: -6.05, z1: -5.10 }, // 原1F->2F楼梯高段斜板（下方可穿行）
    { x0: -1.10, x1: -0.15, y0: 2.65, y1: 3.40, z0: -5.86, z1: -4.96 }, // 原2F->3F楼梯低段实体
    { x0: -2.05, x1: -1.10, y0: 3.25, y1: 4.10, z0: -5.86, z1: -4.96 }, // 原2F->3F楼梯中段斜板
    { x0: -3.05, x1: -2.05, y0: 3.95, y1: 4.88, z0: -5.86, z1: -4.96 }, // 原2F->3F楼梯高段斜板（下方可穿行）
    // [v3.3 贴合阶梯斜板碰撞体] 仅包裹楼梯实体厚度（y0 随台阶抬升），彻底释放楼梯下方净空通行空间！
    { x0: 12.42, x1: 13.38, y0: 0.32, y1: 1.05, z0: -2.05, z1: -1.10 }, // 东楼1F->2F楼梯低段实体
    { x0: 12.42, x1: 13.38, y0: 0.92, y1: 1.68, z0: -3.05, z1: -2.05 }, // 东楼1F->2F楼梯中段斜板（下方留净空）
    { x0: 12.42, x1: 13.38, y0: 1.58, y1: 2.38, z0: -4.18, z1: -3.05 }, // 东楼1F->2F楼梯高段斜板（下方可自由穿行）
    { x0: 11.34, x1: 12.26, y0: 2.48, y1: 3.18, z0: -2.70, z1: -1.80 }, // 东楼2F->3F楼梯低段实体
    { x0: 11.34, x1: 12.26, y0: 3.08, y1: 3.74, z0: -3.65, z1: -2.70 }, // 东楼2F->3F楼梯中段斜板（下方留净空）
    { x0: 11.34, x1: 12.26, y0: 3.68, y1: 4.35, z0: -4.60, z1: -3.65 }, // 东楼2F->3F楼梯高段斜板（下方可自由穿行）
    // [Class 40] 05_west_shrine 拜殿已重建为自声明精确多图元碰撞（可踩踏阶梯/廊台 + 圆柱立柱 + 薄墙 + 精确赛钱箱），彻底移除旧粗粒度方块！
    // [HKProps v3.4] 05_west_shrine 鸟居/地藏/石灯笼/手水舍/绘马架/双狛狐碰撞已由 HKColliderRegistry 统一托管显式静态碰撞体
    // （展望台木长椅已升级为 HKProps v3.2 显式碰撞，移除旧空气墙！）
    // [HKProps Single Source of Truth] 05_west_shrine 投币双筒望远镜 / 全景案内公告栏已由 HKProps 资产自身多图元碰撞体接管
    { x0: -10.48, x1:  -9.55, y0: 0.05, y1: 1.92, z0: 11.25, z1: 14.15 }, // 南段嵌山石垣墙（南端于塌方肩部截断）
    // 西延第2节复古地铁车厢精准分段碰撞（精确留出南北全部 4 扇敞开车门洞口 x:-13.96..-12.66 与 x:-10.18..-8.88 及东端贯通门洞！）
    { x0: -15.30, x1: -13.98, y0: -4.1, y1: -1.48, z0: 15.10, z1: 15.32 },
    { x0: -12.64, x1: -10.20, y0: -4.1, y1: -1.48, z0: 15.10, z1: 15.32 },
    { x0:  -8.86, x1:  -7.55, y0: -4.1, y1: -1.48, z0: 15.10, z1: 15.32 },
    { x0: -15.30, x1: -13.98, y0: -4.1, y1: -1.48, z0: 17.28, z1: 17.50 },
    { x0: -12.64, x1: -10.20, y0: -4.1, y1: -1.48, z0: 17.28, z1: 17.50 },
    { x0:  -8.86, x1:  -7.55, y0: -4.1, y1: -1.48, z0: 17.28, z1: 17.50 },
    { x0:  -7.65, x1:  -7.45, y0: -4.1, y1: -1.48, z0: 15.10, z1: 15.72 },
    { x0:  -7.65, x1:  -7.45, y0: -4.1, y1: -1.48, z0: 16.88, z1: 17.50 },
    { x0: -15.35, x1: -14.90, y0: -4.1, y1: -1.48, z0: 15.10, z1: 17.50 },
    // [硬质资产碰撞规范全图补齐] 西北里山石墙/石灯笼/松树/巨石 + 全图护栏/灯杆/站牌/塌方巨石/楼梯井围栏/公园广播柱
    { x0: -18.35, x1: -11.35, y0: -0.5, y1:  2.20, z0: -13.95, z1: -12.75 }, // 西北里山南挡土石墙
    { x0: -17.85, x1: -11.75, y0: -1.4, y1:  1.20, z0: -18.15, z1: -17.15 }, // 西北里山北挡土石墙
    // [HKProps Single Source of Truth · Class 70] 06_north_river_east_wetland 西北亲水石灯笼与西北里山松树 ×3 已由 HKProps 圆柱/胶囊碰撞体接管
    { x0:   2.28, x1:  15.15, y0:  0.0, y1:  0.95, z0: -15.42, z1: -15.12 }, // 北岸东段连续护栏（让出金字塔楼梯顶口）
    { x0:  -7.15, x1:  -5.80, y0:  0.0, y1:  0.95, z0: -15.42, z1: -15.12 }, // 北岸西段护栏
    // （北岸东西路灯杆、东西反射镜杆、复古红色邮筒已全部升级为 HKProps v3.2 显式多原语碰撞，移除旧硬编码块！）
    // [HKProps Single Source of Truth · Class 70] 06_north_river_east_wetland 北岸滨水警示牌已由 HKProps.buildStreetPost('warningSign') 接管
    { x0:   7.12, x1:   7.58, y0:  0.0, y1:  3.60, z0:   1.32, z1:   1.78 }, // 靠边歪斜信号灯杆
    { x0:   7.18, x1:   7.60, y0:  0.0, y1:  2.40, z0:  -1.10, z1:  -0.66 }, // 靠边公交站牌
    // [HKProps Single Source of Truth] 04_south_park_subway 地铁口立牌已由 HKProps.buildRetroSignboard('subwayPylon') 接管
    // （南侧西段/东段护栏与南侧公园木长椅已全部升级为 HKProps v3.2 显式多原语碰撞，彻底移除旧幽灵蓝框！）
    // [HKProps Single Source of Truth] 04_south_park_subway 广播电线杆已归位至分区并由 HKProps.buildPaHornSpeaker('parkPole') 接管
    { x0:  12.24, x1:  12.44, y0:  2.48, y1: 3.40, z0:  -4.18, z1:  -1.04 }, // 书店2F楼梯井西围栏
    { x0:  12.24, x1:  13.52, y0:  2.48, y1: 3.40, z0:  -1.18, z1:  -0.98 }, // 书店2F楼梯井南围栏
    { x0:  11.16, x1:  11.36, y0:  4.38, y1: 5.25, z0:  -4.60, z1:  -1.72 }, // 书店3F楼梯井西围栏
    { x0:  12.24, x1:  12.44, y0:  4.38, y1: 5.25, z0:  -4.60, z1:  -1.70 }, // 书店3F楼梯井东围栏
    // [HKProps Single Source of Truth] 05_west_shrine 塌方区巨岩(×3) / 古银杏 / 枯树 / 苍松已由 HKProps 多球体与胶囊碰撞体接管
    { x0: -19.25, x1:  -7.25, y0: -4.3, y1: -1.3, z0:  1.05, z1:  1.45 }, // 防空洞南水泥墙
    // （防空洞物资货架与木箱组已升级为 HKProps v3.2 显式多原语碰撞，移除旧空气墙！）
    // [HKProps v3.4] 防空洞手压铸铁老水井碰撞已由 HKColliderRegistry 统一托管显式静态碰撞体
    // [HKProps Single Source of Truth] 05_west_shrine 3 处青苔巨石(climbable 多球体)与倒伏长菌枯木(capsule)已由 HKProps 接管
    { x0:  -8.58, x1:  -8.12, y0: -4.3, y1: -1.4, z0: -7.25, z1: -5.10 }, // 防空洞破损混凝土隔墙北段
    { x0:  -8.58, x1:  -8.12, y0: -4.3, y1: -1.4, z0: -2.35, z1:  1.25 }, // 防空洞破损混凝土隔墙南段
    { x0:  -9.45, x1:  -8.55, y0: -4.3, y1: -2.6, z0: -6.30, z1: -5.25 }, // 破墙北侧倒塌锈蚀防爆门
    { x0: -19.25, x1: -14.50, y0: -4.3, y1: -1.2, z0:  7.75, z1: 12.60 }, // 西北侧被掩埋地铁残壁
    { x0:  -9.75, x1:  -9.05, y0: -3.4, y1: -1.1, z0: 14.05, z1: 14.65 }, // 地铁站台倾斜受损立柱
    // 北侧水岸、西北里山与大跨度跨河断桥碰撞体
    { x0: 15.10, x1: 18.70, y0: -3.7, y1:  5.2, z0: -16.55, z1: -15.35 }, // 跨河铁桥南岸桥台
    { x0: 15.30, x1: 18.50, y0: -3.65, y1: 4.84, z0: -26.15, z1: -24.95 }, // 跨河铁桥河道中央承重桥墩（与真实柱身 3.20x1.20 严格对齐）
    { x0: 15.30, x1: 18.50, y0: -3.65, y1: -0.50, z0: -34.42, z1: -33.28 }, // 北侧剪断桥墩残桩
    // [v3.5 坠河钢桁架碰撞改为构造后由真实 Box3 共享生成，彻底消除漂浮错位蓝盒]
    { x0:  1.90, x1: 15.25, y0: -1.35, y1: -0.02, z0: -15.68, z1: -15.32 }, // 东段完整护岸挡墙（防步道穿入路基土体，不绊顶层踏步）
    { x0: -6.70, x1: -2.40, y0: -0.1, y1:  2.40, z0:  -8.60, z1:  -8.36 }, // 河岸巴士亭薄背墙（亭内敞开可走入接触长椅/垃圾桶）
    // （丸型红邮筒已升级为 HKProps v3.2 显式圆柱/球冠碰撞，移除重复旧方块！）
    // [HKProps Single Source of Truth · Class 70] 西北山坡赤松重复蓝盒已移除（由 buildHeroTrees('pine') 统一接管）
    // [v3.5 已移除原 10 块西北河岸/浅水礁石巨型立方体阻挡盒，全部统一并入可踩踏球冠高度场 window.__walkableRiverRocks]
    // 河道木质系船桩群与倾斜路牌碰撞体
    { x0:  -6.35, x1:  -5.95, y0: -3.7, y1: -1.2, z0: -20.60, z1: -20.20 }, // 系船桩1
    { x0:  -5.95, x1:  -5.55, y0: -3.7, y1: -1.5, z0: -21.25, z1: -20.85 }, // 系船桩2
    { x0:  -6.65, x1:  -6.25, y0: -3.7, y1: -1.7, z0: -22.05, z1: -21.65 }, // 系船桩3
    { x0:   8.45, x1:   8.85, y0: -3.7, y1: -1.3, z0: -18.45, z1: -18.05 }, // 东木桩1
    { x0:   9.05, x1:   9.45, y0: -3.7, y1: -1.6, z0: -18.80, z1: -18.40 }, // 东木桩2
    { x0:  -5.55, x1:  -5.15, y0: -3.7, y1: -1.1, z0: -26.00, z1: -25.60 }, // 翠鸟木桩
    // [v3.5 半沉倾斜路牌碰撞改为构造后由真实 Box3 共享生成，蓝绿盒 100% 重合贴合]
    // 倾斜断桥分段阶梯实体碰撞体（桥体实体阻挡穿模，桥腹下方仍可自由潜游穿过！）
    { x0:  15.15, x1:  18.55, y0:  2.2, y1:  4.6, z0: -30.50, z1: -28.60 }, // 断桥上段
    { x0:  15.15, x1:  18.55, y0:  0.6, y1:  2.8, z0: -32.20, z1: -30.40 }, // 断桥中段
    { x0:  15.15, x1:  18.55, y0: -0.7, y1:  1.2, z0: -33.90, z1: -32.10 }, // 断桥搭靠北残墩段
    { x0:  14.85, x1:  18.95, y0: -3.67, y1: -2.77, z0: -26.52, z1: -24.58 }, // 河中主桥墩水下护基（与真实 4.10x1.95 底座精确对齐）
  ];

  const openPassages = [
    { x0:  0.18, x1:  1.48, y0:  0.10, y1:  4.45, z0: -6.15, z1: -2.80 }, // 原建筑 1F->2F 全程净空！
    { x0: -3.18, x1:  0.15, y0:  2.40, y1:  6.85, z0: -5.98, z1: -4.85 }, // 原建筑 2F->3F 靠北墙全程净空！
    { x0:  0.75, x1:  8.20, y0:  4.20, y1:  6.60, z0: -5.50, z1: -3.90 }, // 步行天桥及门洞全程净空！
    { x0: 12.24, x1: 13.52, y0:  0.10, y1:  4.25, z0: -5.70, z1: -0.85 }, // 东侧 1F->2F 净空
    { x0: 11.20, x1: 12.36, y0:  2.35, y1:  6.20, z0: -4.90, z1: -1.60 }, // 东侧 2F->3F 净空
    { x0:  4.25, x1:  8.95, y0: -3.55, y1:  1.95, z0:  8.50, z1: 11.30 },
    { x0: 11.42, x1: 12.24, y0: -3.45, y1: -1.80, z0: 10.65, z1: 12.25 },
    { x0: -5.45, x1: -4.08, y0: -3.95, y1: -1.55, z0: 14.85, z1: 17.65 },
    { x0: -1.70, x1: -0.35, y0: -3.95, y1: -1.55, z0: 14.85, z1: 17.65 },
    { x0: -7.75, x1: -6.55, y0: -3.95, y1: -1.55, z0: 15.72, z1: 16.88 },
    { x0: -13.98, x1: -12.64, y0: -3.95, y1: -1.55, z0: 14.85, z1: 17.65 },
    { x0: -10.20, x1:  -8.86, y0: -3.95, y1: -1.55, z0: 14.85, z1: 17.65 },
    { x0: 10.45, x1: 12.35, y0: -4.30, y1: -1.40, z0: -17.60, z1: -6.80 }, // 河岸排水暗渠与书店地下室破损防水门通道！
  ];

  let _built = false;
  let _sceneRef = null;

  function _drainPending() {
    if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI._drainStaticBoxes === 'function') {
      try { window.HikarizakaZoneAPI._drainStaticBoxes(staticBoxes); } catch (_e) {}
    }
  }
  function _resolveGlobals() {
    let leafMat = window.leafM || null;
    try { if (typeof leafM !== 'undefined' && leafM) leafMat = leafM; } catch (_e) {}
    let glowMush = window.glowMushroomMat || null;
    try { if (typeof glowMushroomMat !== 'undefined' && glowMushroomMat) glowMush = glowMushroomMat; } catch (_e) {}
    let glowStem = window.glowStemMat || null;
    try { if (typeof glowStemMat !== 'undefined' && glowStemMat) glowStem = glowStemMat; } catch (_e) {}
    let emTable = window.EM || null;
    try { if (typeof EM !== 'undefined' && EM) emTable = EM; } catch (_e) {}
    return { leafMat, glowMush, glowStem, emTable };
  }

  function _isFoliageMat(mat, G) {
    if (!mat) return true;
    const Mref = (typeof M !== 'undefined') ? M : null;
    if (mat === G.leafMat || mat === G.glowMush || mat === G.glowStem) return true;
    if (Mref && (mat === Mref.moss || mat === Mref.vine)) return true;
    if (mat.color) {
      const hsl = {}; mat.color.getHSL(hsl);
      const em = G.emTable || {};
      if (hsl.h > 0.20 && hsl.h < 0.44 && hsl.s > 0.22 &&
          mat !== em.trainGreen && mat !== em.boothGreen && mat !== em.subwayTeal && mat !== em.roofMetal && mat !== em.trainSeat) {
        return true;
      }
    }
    return false;
  }

  function overlapsPassage(b) {
    for (const p of openPassages) {
      if (b.max.x > p.x0 && b.min.x < p.x1 && b.max.y > p.y0 && b.min.y < p.y1 && b.max.z > p.z0 && b.min.z < p.z1) {
        if (Math.max(b.max.x - b.min.x, b.max.z - b.min.z) < 3.6 && (b.max.y - b.min.y) < 3.2) return true;
      }
    }
    return false;
  }

  function buildStaticColliders() {
    if (_built) return staticBoxes;
    _built = true;
    _drainPending();
    const G = _resolveGlobals();
    const worldRef = (typeof world !== 'undefined') ? world : (window.world || null);
    if (worldRef && typeof worldRef.updateMatrixWorld === 'function') worldRef.updateMatrixWorld(true);
    const tmpBox = new TT.Box3();
    const Mref = (typeof M !== 'undefined') ? M : null;
    const glassInkRef = (typeof glassInk !== 'undefined') ? glassInk : null;
    const skipMats = new Set([Mref && Mref.glass, Mref && Mref.pane, glassInkRef, G.leafMat].filter(Boolean));
    const roots = (typeof staticRoots !== 'undefined' && Array.isArray(staticRoots)) ? staticRoots : [];
    const vegRef = (typeof vegetation !== 'undefined') ? vegetation : window.vegetation;
    const cablesRef = (typeof cables !== 'undefined') ? cables : null;
    const foliageZones = (window.AssetRegistry && Array.isArray(window.AssetRegistry.foliageZones)) ? window.AssetRegistry.foliageZones : [];
    const visit = (node, vegRoot) => {
      if (!node) return;
      if (node.userData && node.userData.propSource) return; // HKProps subtree excluded (owned by HKProps colliders)
      if (node.isMesh && node.geometry && node.visible && !node.isLine && !node.isLineSegments && !node.isPoints) {
        const mat = Array.isArray(node.material) ? node.material[0] : node.material;
        if (mat && !mat.transparent && !skipMats.has(mat)) {
          tmpBox.setFromObject(node);
          if (!tmpBox.isEmpty()) {
            const sx = tmpBox.max.x - tmpBox.min.x, sy = tmpBox.max.y - tmpBox.min.y, sz = tmpBox.max.z - tmpBox.min.z;
            const isSlenderRoot = Mref && (mat === Mref.root || mat === Mref.rootDark) && Math.min(sx, sz) < 0.26;
            if (vegRoot || _isFoliageMat(mat, G) || isSlenderRoot) {
              if (Math.max(sx, sz) > 0.16 && Math.max(sx, sz) < 3.5 && tmpBox.min.y < 6.0) {
                foliageZones.push({
                  x: (tmpBox.min.x + tmpBox.max.x) * 0.5, y: tmpBox.min.y, z: (tmpBox.min.z + tmpBox.max.z) * 0.5,
                  r: Math.max(0.45, Math.min(1.1, Math.max(sx, sz) * 0.55)),
                });
              }
            } else if (sy < 0.34 || (sx * sy * sz) < 0.012) {
              // skip thin floor slabs / tiny greebles
            } else if (tmpBox.min.y > 5.8 && sy < 0.78) {
              // skip high roof trims
            } else if (sx > 8.5 && sz > 8.5) {
              // skip huge terrain slabs
            } else if (tmpBox.min.y < -4.42 && tmpBox.max.y < -4.22) {
              // skip submerged base plates
            } else if (!overlapsPassage(tmpBox)) {
              staticBoxes.push({
                x0: tmpBox.min.x, x1: tmpBox.max.x, y0: tmpBox.min.y, y1: tmpBox.max.y,
                z0: tmpBox.min.z, z1: tmpBox.max.z, role: 'arch_auto',
              });
            }
          }
        }
      }
      const children = node.children || [];
      for (let i = 0; i < children.length; i++) visit(children[i], vegRoot);
    };
    for (let i = 0; i < roots.length; i++) {
      const root = roots[i];
      if (!root || root === cablesRef) continue;
      visit(root, root === vegRef);
    }
    // Default micro foliage zones (parks / garden patches)
    for (const [fx, fy, fz, fr] of [
      [-4.8, 0.1, 11.2, 1.4], [-1.5, 0.1, 13.8, 1.5], [1.2, 0.1, 12.2, 1.3], [-5.2, 0.1, 15.6, 1.5],
      [5.1, 0.14, 15.5, 0.9], [9.8, 0.14, 16.0, 0.9], [14.5, 0.1, 11.8, 1.0],
      [-4.8, -3.32, 12.9, 0.9], [1.9, -3.32, 12.8, 0.9], [-4.9, -4.1, -4.9, 1.0], [8.5, -4.2, -5.5, 1.0],
    ]) foliageZones.push({ x: fx, y: fy, z: fz, r: fr });
    _syncWildlifeCollide();
    return staticBoxes;
  }

  let _hkStaticSynced = false;
  function _syncWildlifeCollide() {
    const hk = window.HK;
    const hasReg = !!(hk && hk.Collide && typeof hk.Collide.registerBoxes === 'function');
    if (!hasReg) return;
    if (_hkStaticSynced) return;
    // Mirror legacy animal obstacle filter (above-ground land boxes only).
    const unified = staticBoxes.filter((b) =>
      b && Number.isFinite(b.x0) && Number.isFinite(b.x1) &&
      (b.y1 === undefined || b.y1 > -0.35) &&
      (b.z0 === undefined || b.z0 >= -15.6) &&
      !(b.x0 >= 20.4 && b.x1 <= 22.3 && b.z0 >= 7.3 && b.z1 <= 8.9)
    );
    try { hk.Collide.registerBoxes(unified); _hkStaticSynced = true; } catch (_e) {}
  }

  // ---------------------------------------------------------------------------
  // Static-only floor height / normal compat facade
  // ---------------------------------------------------------------------------
  function _propRootNear(pr, qx, qz, pad) {
    if (!pr || !pr.userData) return false;
    let wb = pr.userData.__hkWorldColSpan;
    if (!wb && window.HKProps && typeof window.HKProps.getWorldColliders === 'function') {
      const tmp = [];
      window.HKProps.getWorldColliders(pr, tmp);
      if (tmp.length) {
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (let i = 0; i < tmp.length; i++) {
          const tc = tmp[i];
          if (tc.x0 < x0) x0 = tc.x0; if (tc.x1 > x1) x1 = tc.x1;
          if (tc.z0 < z0) z0 = tc.z0; if (tc.z1 > z1) z1 = tc.z1;
        }
        if (Number.isFinite(x0)) wb = pr.userData.__hkWorldColSpan = { x0, x1, z0, z1 };
      }
    }
    if (wb) return qx >= wb.x0 - pad && qx <= wb.x1 + pad && qz >= wb.z0 - pad && qz <= wb.z1 + pad;
    return Math.abs(pr.position.x - qx) <= pad && Math.abs(pr.position.z - qz) <= pad;
  }

  function getFloorHeight(x, z, curY, forDynamicProp) {
    const yRef = (typeof curY === 'number' && Number.isFinite(curY)) ? curY : 0.52;
    let extProviderY = null;
    if (window.HikarizakaZoneAPI) {
      const extY = window.HikarizakaZoneAPI.queryFloorHeight(x, z, curY);
      if (extY !== null && extY !== undefined && Number.isFinite(extY)) extProviderY = extY;
    }
    // Basement pipe steps (02_east_shops ramp)
    if (yRef < -1.35 && x >= 10.65 && x <= 12.15 && z >= -7.25 && z <= -5.95) {
      const st = Math.max(0, Math.min(1, (-5.95 - z) / 1.25));
      return -4.25 + (-2.95 + 4.25) * st;
    }
    if (x > 19.45 && typeof window.__eastFloorY === 'function') return window.__eastFloorY(x, z, curY);
    if (z < -7.25 && typeof window.__northFloorY === 'function') return window.__northFloorY(x, z, curY);
    const cands = [];
    if (typeof window.__westTerrainY === 'function' && x < -7.25) {
      if (yRef < -2.10) {
        if (z < 1.35) return -4.24;
        if (z > 7.65) return z < 14.62 ? -3.35 : -4.24;
      }
      if (x >= -13.15 && x <= -10.70 && z >= 10.15 && z <= 13.65 && yRef >= 1.9) cands.push(2.52);
      cands.push(window.__westTerrainY(x, z));
    }
    if (x > -7.2 && x < 19.4 && z > -7.2 && z < 17.9) {
      const inOrigWater = (x > 1.65 && x < 5.35 && z > 3.70 && z < 6.10);
      const onNorthSidewalk = (z >= 1.18 && z <= 2.08 && x > -7.2 && x < 14.55);
      const onSouthSidewalk = (z >= 7.18 && z <= 9.05 && x > -7.2 && x < 19.4);
      const pbdx = x - 7.75, pbdz = z - 4.75;
      const pblx = pbdx * 0.971338 - pbdz * 0.237703, pblz = pbdx * 0.237703 + pbdz * 0.971338;
      const onPlankBridge = (Math.abs(pblx) <= 1.32 && Math.abs(pblz) <= 0.44);
      if (onPlankBridge) cands.push(0.13);
      else if (inOrigWater) cands.push(-0.26);
      else if (onNorthSidewalk || onSouthSidewalk) cands.push(0.155);
      else cands.push(0.08);
    }
    if (z > 7.75 && z < 18.0 && x > -19.3 && x < 19.4) cands.push(0.10);
    // Flat retaining areas / elevated stage edges retained from legacy height map
    if (x >= 14.02 && x <= 15.98 && z >= 13.10 && z <= 15.02 && yRef >= 0.85) cands.push(1.27);
    if (x >= 15.60 && x <= 17.16 && z >= -3.92 && z <= -2.44 && yRef >= 0.08) cands.push(0.27);
    if (x >= 11.72 && x <= 13.18 && z >= 10.80 && z <= 11.50 && yRef >= 0.26) cands.push(0.46);
    // Subway stairwell ramp (south park entrance x: 4.45..8.70)
    const inSubHole = (x > 4.35 && x < 8.85 && z > 8.55 && z < 11.25);
    if (inSubHole) cands.push(0.05 + (-3.35 - 0.05) * Math.max(0, Math.min(1, (x - 4.45) / 4.25)));
    if (x > -6.18 && x < 1.56 && z > -6.20 && z < 1.30) {
      cands.push(0.34);
      const inH1 = (x > 0.42 && x < 1.32 && z > -5.70 && z < -3.45);
      const inH2 = (x > -2.80 && x < -0.35 && z > -5.85 && z < -5.00);
      if (!inH1) cands.push(2.65);
      if (!inH2 && z < -1.2) cands.push(4.99);
      if (!forDynamicProp && x > 0.22 && x < 1.56 && z <= -2.75 && z >= -6.22) cands.push(0.35 + (2.66 - 0.35) * Math.max(0, Math.min(1, (-3.16 - z) / 2.65)));
      if (!forDynamicProp && x <= 0.35 && x >= -3.45 && z > -6.22 && z < -4.72) cands.push(2.68 + (5.00 - 2.68) * Math.max(0, Math.min(1, (-0.15 - x) / 2.65)));
    }
    if (z > -5.55 && z < -3.95) {
      if (x >= 0.65 && x <= 1.60) cands.push(4.99 + (4.38 - 4.99) * Math.max(0, Math.min(1, (x - 0.85) / 0.60)));
      if (x >= 1.40 && x <= 8.15) cands.push(4.38);
    }
    if (x > 7.75 && x < 13.70 && z > -6.20 && z < 1.20) {
      const inHatch = (x > 12.50 && x < 13.30 && z > -5.45 && z < -4.75);
      if (!inHatch) cands.push(0.34);
      const inES2 = (x > 12.44 && x < 13.36 && z > -4.00 && z < -1.40);
      const inES3 = (x > 11.38 && x < 12.24 && z > -4.45 && z < -2.05);
      if (!inES2 && z < -0.10) cands.push(2.48);
      if (!inES3 && z < -1.25) cands.push(4.38);
    }
    if (z > 7.75 && z < 14.62 && x > -7.15 && x < 19.35) cands.push(-3.35);
    if (z >= 14.62 && z < 17.90 && x > -7.15 && x < 19.35) {
      cands.push(-4.22);
      if (x > -6.75 && x < 0.95 && z > 15.18 && z < 17.42) cands.push(-3.76);
    }
    if (x > -7.10 && x < -0.45 && z > -7.10 && z < 1.25) cands.push(-4.26);
    if (x > 8.15 && x < 13.40 && z > -7.10 && z < 0.96) cands.push(-4.22);
    // HKProps climbable tops (benches / tables / crates / steps)
    if (Array.isArray(window.__HIKARI_PROP_COLLIDER_ROOTS) && window.HKProps && typeof window.HKProps.queryClimbableTopY === 'function') {
      const climbCols = [];
      for (let i = 0; i < window.__HIKARI_PROP_COLLIDER_ROOTS.length; i++) {
        const pr = window.__HIKARI_PROP_COLLIDER_ROOTS[i];
        if (!pr || !pr.parent || !pr.visible || (pr.userData && pr.userData.__hkDynamicBody)) continue;
        if (!_propRootNear(pr, x, z, 4.5)) continue;
        window.HKProps.getWorldColliders(pr, climbCols);
      }
      if (climbCols.length) {
        const onWestSidewalk = (x >= -9.05 && x <= -7.25 && z >= 6.2 && z <= 17.8 && yRef < 0.95);
        const maxStep = onWestSidewalk ? 0.36 : 0.52;
        const topY = window.HKProps.queryClimbableTopY(x, z, yRef, maxStep, climbCols);
        if (topY > -5.0 && (!onWestSidewalk || topY <= yRef + 0.42)) cands.push(topY);
      }
    }
    if (extProviderY !== null) cands.push(extProviderY);
    let best = -5.5;
    for (let i = 0; i < cands.length; i++) {
      const h = cands[i];
      if (h <= yRef + 0.48 && h > best) best = h;
    }
    if (best > -5.0) return best;
    return cands.length ? Math.min.apply(null, cands) : 0.08;
  }

  function getFloorNormal(x, z, curY, out) {
    const eps = 0.16;
    const hC = getFloorHeight(x, z, curY, true);
    let hXp = getFloorHeight(x + eps, z, curY, true);
    let hXm = getFloorHeight(x - eps, z, curY, true);
    let hZp = getFloorHeight(x, z + eps, curY, true);
    let hZm = getFloorHeight(x, z - eps, curY, true);
    if (Math.abs(hXp - hC) > 0.35) hXp = hC;
    if (Math.abs(hXm - hC) > 0.35) hXm = hC;
    if (Math.abs(hZp - hC) > 0.35) hZp = hC;
    if (Math.abs(hZm - hC) > 0.35) hZm = hC;
    const n = out || new TT.Vector3();
    n.set(-(hXp - hXm) / (2 * eps), 1, -(hZp - hZm) / (2 * eps)).normalize();
    return n;
  }

  const bodies = [];
  function addBody() { return null; } // static-only overview: dynamic rigid bodies are retired
  function wake() {}
  function applyImpulse() {}
  function buildStaticColliderList() { return buildStaticColliders(); }

  const Physics3D = {
    staticBoxes,
    bodies,
    buildStaticColliders,
    getFloorHeight,
    getFloorNormal,
    addBody,
    wake,
  };
  window.Physics3D = Physics3D;
  if (window.Hikarizaka) window.Hikarizaka.Physics3D = Physics3D;

  // ---------------------------------------------------------------------------
  // [B] Collider wireframe visualizer (static architecture + HKProps authored
  // multi-primitive colliders + animal HK.Collide obstacles)
  // ---------------------------------------------------------------------------
  const overlayRoot = new TT.Group();
  overlayRoot.name = '__HK_COLLIDER_REGISTRY_VIS__';
  overlayRoot.visible = false;
  overlayRoot.userData.__hkRegistryOverlay = true;
  overlayRoot.userData.noRaycast = true;
  const grpStatic = new TT.Group(); grpStatic.name = 'VisArchStaticBoxes'; overlayRoot.add(grpStatic);
  const grpProps = new TT.Group(); grpProps.name = 'VisHKPropsMultiPrimitive'; overlayRoot.add(grpProps);
  const grpHK = new TT.Group(); grpHK.name = 'VisHKCollideObstacles'; overlayRoot.add(grpHK);
  const grpRock = new TT.Group(); grpRock.name = 'VisWalkableRocks'; overlayRoot.add(grpRock);
  const grpDyn = new TT.Group(); grpDyn.name = 'VisDynamicAgents'; overlayRoot.add(grpDyn);
  const grpHit = new TT.Group(); grpHit.name = 'VisHitSpheres'; overlayRoot.add(grpHit);

  const noRaycast = () => {};
  let _staticBuilt = false;
  let _propEntries = new Map(); // root -> { dbg, sig, hasDyn }
  let _hkBuilt = false, _hkCount = -1;
  let _rockBuilt = false;
  let _uiBound = false;
  let _tickAcc = 0;

  function _calcPropColSig(pr) {
    if (!pr) return '';
    const ud = pr.userData || {};
    if (!pr.parent || !pr.visible || ud.__hkHeld || ud.__hkSkipCollide) return 'HELD';
    if (typeof pr.updateMatrixWorld === 'function') pr.updateMatrixWorld(true);
    const pe = pr.matrixWorld ? pr.matrixWorld.elements : null;
    const cols = Array.isArray(ud.colliders) ? ud.colliders : [];
    let sig = String(cols.length);
    if (pe) {
      sig += '@' + Math.round(pe[0]*500) + ',' + Math.round(pe[1]*500) + ',' + Math.round(pe[4]*500)
        + ',' + Math.round(pe[5]*500) + ',' + Math.round(pe[8]*500) + ',' + Math.round(pe[10]*500)
        + ',' + Math.round(pe[12]*500) + ',' + Math.round(pe[13]*500) + ',' + Math.round(pe[14]*500);
    }
    const attached = (node, root) => {
      let cur = node;
      while (cur) { if (cur === root) return true; cur = cur.parent; }
      return false;
    };
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (!c) continue;
      const nd = c.node || c.bindTo;
      if (nd) {
        if (!nd.parent || !attached(nd, pr) || (nd.userData && (nd.userData.__hkSkipCollide || nd.userData.__hkHeld))) { sig += '|SKIP'; continue; }
        if (nd.matrixWorld) {
          const e = nd.matrixWorld.elements;
          sig += '|' + Math.round(e[0]*500) + ',' + Math.round(e[1]*500) + ',' + Math.round(e[2]*500)
            + ',' + Math.round(e[5]*500) + ',' + Math.round(e[6]*500) + ',' + Math.round(e[10]*500)
            + ',' + Math.round(e[12]*500) + ',' + Math.round(e[13]*500) + ',' + Math.round(e[14]*500);
        }
      }
    }
    return sig;
  }

  function _makePropEntry(pr) {
    const dbg = window.HKProps.buildColliderDebugGroup(pr);
    dbg.traverse((o) => { o.raycast = noRaycast; if (o.renderOrder < 900) o.renderOrder = 903; });
    grpProps.add(dbg);
    const ud = (pr && pr.userData) || {};
    const cols = Array.isArray(ud.colliders) ? ud.colliders : [];
    const hasDyn = cols.some((c) => c && (c.node || c.bindTo || c.linkedInteractable)) || !!ud.hkPortable ||
      !!ud.__hkDynamicBody || !!ud.__hkPhysBody || (Array.isArray(ud.detachables) && ud.detachables.length > 0);
    return { dbg, sig: hasDyn ? _calcPropColSig(pr) : '', hasDyn };
  }

  function _disposeGroupChildren(g) {
    const kids = g.children.slice();
    for (let i = 0; i < kids.length; i++) {
      const ch = kids[i];
      g.remove(ch);
      ch.traverse((o) => {
        if (o.geometry && typeof o.geometry.dispose === 'function') o.geometry.dispose();
        if (o.material && typeof o.material.dispose === 'function') o.material.dispose();
      });
    }
  }

  function _mergedBoxes(boxes, edgeColor, fillColor, fillOpacity, targetGroup) {
    if (!boxes || !boxes.length) return 0;
    const linePos = [], triPos = [];
    const pushEdge = (ax, ay, az, bx, by, bz) => { linePos.push(ax, ay, az, bx, by, bz); };
    const pushQuad = (a, b, c, d) => {
      triPos.push(a[0],a[1],a[2], b[0],b[1],b[2], c[0],c[1],c[2]);
      triPos.push(a[0],a[1],a[2], c[0],c[1],c[2], d[0],d[1],d[2]);
    };
    let count = 0;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (!b || b._suppressed || !Number.isFinite(b.x0) || !Number.isFinite(b.x1)) continue;
      const y0 = Math.min(b.y0, b.y1), y1 = Math.max(b.y0, b.y1);
      if ((y1 - y0) < 1e-4) continue;
      let p000, p100, p101, p001, p010, p110, p111, p011;
      const obb = b._obb2d;
      if (obb && Number.isFinite(obb.cx) && Number.isFinite(obb.cz) && Number.isFinite(obb.hx) && Number.isFinite(obb.hz)) {
        const c = (obb.cosY !== undefined) ? obb.cosY : Math.cos(obb.yaw || 0);
        const s = (obb.sinY !== undefined) ? obb.sinY : Math.sin(obb.yaw || 0);
        const ux = c * obb.hx, uz = -s * obb.hx;
        const vx = s * obb.hz, vz = c * obb.hz;
        const cx = obb.cx, cz = obb.cz;
        p000 = [cx - ux - vx, y0, cz - uz - vz];
        p100 = [cx + ux - vx, y0, cz + uz - vz];
        p101 = [cx + ux + vx, y0, cz + uz + vz];
        p001 = [cx - ux + vx, y0, cz - uz + vz];
        p010 = [p000[0], y1, p000[2]];
        p110 = [p100[0], y1, p100[2]];
        p111 = [p101[0], y1, p101[2]];
        p011 = [p001[0], y1, p001[2]];
      } else {
        const x0 = Math.min(b.x0, b.x1), x1 = Math.max(b.x0, b.x1);
        const z0 = Math.min(b.z0, b.z1), z1 = Math.max(b.z0, b.z1);
        if ((x1 - x0) < 1e-4 || (z1 - z0) < 1e-4) continue;
        p000=[x0,y0,z0]; p100=[x1,y0,z0]; p101=[x1,y0,z1]; p001=[x0,y0,z1];
        p010=[x0,y1,z0]; p110=[x1,y1,z0]; p111=[x1,y1,z1]; p011=[x0,y1,z1];
      }
      count++;
      pushEdge(...p000, ...p100); pushEdge(...p100, ...p101);
      pushEdge(...p101, ...p001); pushEdge(...p001, ...p000);
      pushEdge(...p010, ...p110); pushEdge(...p110, ...p111);
      pushEdge(...p111, ...p011); pushEdge(...p011, ...p010);
      pushEdge(...p000, ...p010); pushEdge(...p100, ...p110);
      pushEdge(...p101, ...p111); pushEdge(...p001, ...p011);
      pushQuad(p010,p110,p111,p011);
      pushQuad(p000,p001,p101,p100);
      pushQuad(p001,p011,p111,p101);
      pushQuad(p000,p100,p110,p010);
      pushQuad(p100,p101,p111,p110);
      pushQuad(p000,p010,p011,p001);
    }
    if (!count) return 0;
    const lg = new TT.BufferGeometry();
    lg.setAttribute('position', new TT.Float32BufferAttribute(linePos, 3));
    const lm = new TT.LineBasicMaterial({ color: edgeColor, transparent: true, opacity: 0.92, depthTest: true });
    const ls = new TT.LineSegments(lg, lm);
    ls.raycast = noRaycast; ls.renderOrder = 900;
    targetGroup.add(ls);
    const tg = new TT.BufferGeometry();
    tg.setAttribute('position', new TT.Float32BufferAttribute(triPos, 3));
    tg.computeVertexNormals();
    const tm = new TT.MeshBasicMaterial({ color: fillColor, transparent: true, opacity: fillOpacity, side: TT.DoubleSide, depthWrite: false });
    const tmMesh = new TT.Mesh(tg, tm);
    tmMesh.raycast = noRaycast; tmMesh.renderOrder = 899;
    targetGroup.add(tmMesh);
    return count;
  }

  function _buildStaticOverlay() {
    if (_staticBuilt) return;
    _staticBuilt = true;
    _disposeGroupChildren(grpStatic);
    const boxes = staticBoxes.filter((b) => b && !b._suppressed && !b._isStaticHKProp);
    _mergedBoxes(boxes, 0x38bdf8, 0x0284c7, 0.10, grpStatic);
    const el = document.getElementById('clCntFP');
    if (el) {
      const propCount = _countPropColliders();
      el.textContent = String(boxes.length) + (propCount ? ` + ${propCount}资产` : '');
    }
  }

  function _countPropColliders() {
    let count = 0;
    for (const e of _propEntries.values()) {
      const n = e && e.dbg && e.dbg.userData && e.dbg.userData.colliderCount;
      count += Number(n) || 0;
    }
    return count;
  }

  function _refreshPropOverlay() {
    if (!window.HKProps || typeof window.HKProps.buildColliderDebugGroup !== 'function') return;
    const roots = Array.isArray(window.__HIKARI_PROP_COLLIDER_ROOTS) ? window.__HIKARI_PROP_COLLIDER_ROOTS : [];
    const alive = new Set(roots);
    // Remove stale roots
    for (const [root, entry] of _propEntries) {
      if (!alive.has(root) || !root.parent || !root.visible) {
        if (entry && entry.dbg && entry.dbg.parent) entry.dbg.parent.remove(entry.dbg);
        entry.dbg && entry.dbg.traverse((o) => {
          if (o.geometry && o.geometry.dispose) o.geometry.dispose();
          if (o.material && o.material.dispose) o.material.dispose();
        });
        _propEntries.delete(root);
      }
    }
    // Add new roots
    for (let i = 0; i < roots.length; i++) {
      const pr = roots[i];
      if (!pr || !pr.parent || !pr.visible || _propEntries.has(pr)) continue;
      _propEntries.set(pr, _makePropEntry(pr));
    }
    const el = document.getElementById('clCntFP');
    if (el) {
      const boxes = staticBoxes.filter((b) => b && !b._suppressed && !b._isStaticHKProp);
      const propCount = _countPropColliders();
      el.textContent = String(boxes.length) + (propCount ? ` + ${propCount}资产` : '');
    }
  }

  function _tickPropOverlay() {
    if (!grpProps.visible) return;
    const roots = Array.isArray(window.__HIKARI_PROP_COLLIDER_ROOTS) ? window.__HIKARI_PROP_COLLIDER_ROOTS : [];
    // Detect root set changes (studio asset switch / new props spawned)
    let needsRefresh = false;
    if (roots.length !== _propEntries.size) needsRefresh = true;
    else {
      for (let i = 0; i < roots.length; i++) {
        if (!_propEntries.has(roots[i])) { needsRefresh = true; break; }
      }
    }
    if (needsRefresh) _refreshPropOverlay();
    for (const [pr, entry] of _propEntries) {
      if (!pr || !pr.parent || !pr.visible) { if (entry.dbg) entry.dbg.visible = false; continue; }
      if (!entry.hasDyn) { entry.dbg.visible = true; continue; }
      entry.dbg.visible = true;
      const sig = _calcPropColSig(pr);
      if (sig !== entry.sig) {
        if (entry.dbg && entry.dbg.parent) entry.dbg.parent.remove(entry.dbg);
        if (entry.dbg) entry.dbg.traverse((o) => {
          if (o.geometry && o.geometry.dispose) o.geometry.dispose();
          if (o.material && o.material.dispose) o.material.dispose();
        });
        const next = _makePropEntry(pr);
        for (const [k, v] of _propEntries) if (k === pr) { _propEntries.set(k, next); break; }
        entry.dbg = next.dbg; entry.sig = next.sig; entry.hasDyn = next.hasDyn;
      }
    }
  }

  function _syncHKObstacleOverlay() {
    if (!grpHK.visible) return;
    const hk = window.HK;
    const boxes = (hk && hk.Collide && Array.isArray(hk.Collide.boxes)) ? hk.Collide.boxes : [];
    if (_hkBuilt && _hkCount === boxes.length) return;
    _hkBuilt = true; _hkCount = boxes.length;
    _disposeGroupChildren(grpHK);
    const solid = boxes.filter((b) => b && !b.aquaticPass);
    const aqua = boxes.filter((b) => b && b.aquaticPass);
    const c1 = _mergedBoxes(solid, 0x22ff88, 0x16a34a, 0.16, grpHK);
    const c2 = _mergedBoxes(aqua, 0x2dd4bf, 0x0d9488, 0.08, grpHK);
    const el = document.getElementById('clCntHK');
    if (el) el.textContent = String(c1 + c2);
  }

  function _buildRockOverlay() {
    if (_rockBuilt) return;
    _rockBuilt = true;
    _disposeGroupChildren(grpRock);
    const wRocks = Array.isArray(window.__walkableRiverRocks) ? window.__walkableRiverRocks : [];
    const wLogs  = Array.isArray(window.__walkableDriftwood)  ? window.__walkableDriftwood  : [];
    const rockWireMat = new TT.MeshBasicMaterial({ color: 0xc084fc, wireframe: true, transparent: true, opacity: 0.72 });
    const domeBaseGeo = new TT.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
    for (const rk of wRocks) {
      const dm = new TT.Mesh(domeBaseGeo, rockWireMat);
      dm.position.set(rk.cx, rk.baseY, rk.cz);
      dm.scale.set(rk.rx, Math.max(0.05, rk.topY - rk.baseY), rk.rz);
      dm.raycast = noRaycast; dm.renderOrder = 901;
      grpRock.add(dm);
    }
    for (const lg of wLogs) {
      const dm = new TT.Mesh(domeBaseGeo, rockWireMat);
      dm.position.set(lg.cx, lg.baseY, lg.cz);
      dm.scale.set(lg.rx, Math.max(0.05, lg.topY - lg.baseY), lg.rz);
      dm.raycast = noRaycast; dm.renderOrder = 901;
      grpRock.add(dm);
    }
    const el = document.getElementById('clCntRock');
    if (el) el.textContent = String(wRocks.length + wLogs.length);
  }

  function syncLayers() {
    const chk = (id) => {
      const el = (typeof document !== 'undefined' && typeof document.getElementById === 'function') ? document.getElementById(id) : null;
      return el ? !!el.checked : true;
    };
    const showHK = chk('clChkHK'), showRock = chk('clChkRock'), showFP = chk('clChkFP'), showDyn = chk('clChkDyn'), showHit = chk('clChkHit');
    grpHK.visible = !!(overlayRoot.visible && showHK);
    grpRock.visible = !!(overlayRoot.visible && showRock);
    grpStatic.visible = !!(overlayRoot.visible && showFP);
    grpProps.visible = !!(overlayRoot.visible && showFP);
    grpDyn.visible = !!(overlayRoot.visible && showDyn);
    grpHit.visible = !!(overlayRoot.visible && showHit);
  }

  function _updateButtons(on) {
    if (typeof document === 'undefined') return;
    const btn = document.getElementById('colliderVisBtn');
    if (btn && btn.classList) btn.classList.toggle('active', !!on);
    const stBtn = document.getElementById('colliderToggle');
    if (stBtn) {
      if (stBtn.classList) stBtn.classList.toggle('on', !!on);
      stBtn.textContent = on ? '📦 碰撞: 开(B)' : '📦 碰撞盒(B)';
    }
    const legend = document.getElementById('colliderLegend');
    if (legend) legend.style.display = on ? 'block' : 'none';
  }

  function setVisible(on) {
    const target = !!on;
    if (target) {
      buildStaticColliders();
      _buildStaticOverlay();
      _refreshPropOverlay();
      _buildRockOverlay();
      _syncHKObstacleOverlay();
    }
    overlayRoot.visible = target;
    _updateButtons(target);
    syncLayers();
    if (target) {
      _syncHKObstacleOverlay();
      const elDyn = document.getElementById('clCntDyn');
      if (elDyn) {
        let dynCount = 0;
        for (const e of _propEntries.values()) if (e && e.hasDyn) dynCount++;
        elDyn.textContent = String(dynCount);
      }
      const elHit = document.getElementById('clCntHit');
      if (elHit) elHit.textContent = '0';
    }
  }
  function toggle() { setVisible(!overlayRoot.visible); }

  function refresh() {
    if (!overlayRoot.visible) return;
    _staticBuilt = false;
    _hkBuilt = false;
    _buildStaticOverlay();
    // Full prop rebuild (dispose old)
    for (const [, entry] of _propEntries) {
      if (entry && entry.dbg && entry.dbg.parent) entry.dbg.parent.remove(entry.dbg);
    }
    _propEntries.clear();
    _refreshPropOverlay();
    _syncHKObstacleOverlay();
  }

  function syncScene(sceneArg) {
    _sceneRef = sceneArg || (typeof scene !== 'undefined' ? scene : null);
    if (_sceneRef && overlayRoot.parent !== _sceneRef && typeof _sceneRef.add === 'function') _sceneRef.add(overlayRoot);
    buildStaticColliders();
    _drainPending();
    _syncWildlifeCollide();
    if (overlayRoot.visible) refresh();
  }

  function tick(dt) {
    if (!overlayRoot.visible) return;
    _tickAcc += (typeof dt === 'number' && Number.isFinite(dt)) ? dt : 0.016;
    if (_tickAcc < 0.12) return;
    _tickAcc = 0;
    _tickPropOverlay();
    _syncHKObstacleOverlay();
  }

  function _bindUI() {
    if (_uiBound || typeof document === 'undefined') return;
    _uiBound = true;
    const legend = document.getElementById('colliderLegend');
    if (legend && legend.parentNode) {
      try { legend.parentNode.removeChild(legend); document.body.appendChild(legend); } catch (_e) {}
    }
    const btn = document.getElementById('colliderVisBtn');
    if (btn) btn.addEventListener('click', (e) => { e.stopPropagation(); toggle(); });
    const stBtn = document.getElementById('colliderToggle');
    if (stBtn) stBtn.addEventListener('click', (e) => { e.stopPropagation(); toggle(); });
    const closeBtn = document.getElementById('colliderCloseBtn');
    if (closeBtn) closeBtn.addEventListener('click', (e) => { e.stopPropagation(); setVisible(false); });
    for (const id of ['clChkHK', 'clChkRock', 'clChkFP', 'clChkDyn', 'clChkHit']) {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', syncLayers);
    }
    window.addEventListener('keydown', (e) => {
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === 'b' || e.key === 'B') { toggle(); }
    });
  }

  // Attach overlay to the active scene immediately
  if (typeof scene !== 'undefined' && scene && typeof scene.add === 'function') {
    _sceneRef = scene;
    scene.add(overlayRoot);
  }
  if (typeof document !== 'undefined' && document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _bindUI, { once: true });
  } else {
    _bindUI();
  }

  const api = {
    staticBoxes,
    bodies,
    buildStaticColliders,
    getFloorHeight,
    getFloorNormal,
    syncScene,
    refresh,
    tick,
    toggle,
    setVisible,
    isVisible: () => overlayRoot.visible,
    syncLayers,
    _syncWildlifeCollide,
    getStats: () => ({
      staticBoxes: staticBoxes.length,
      propRoots: _propEntries.size,
      propColliders: _countPropColliders(),
      hkObstacles: (window.HK && window.HK.Collide && Array.isArray(window.HK.Collide.boxes)) ? window.HK.Collide.boxes.length : 0,
      visible: overlayRoot.visible,
    }),
  };
  window.HKColliderRegistry = api;
  HKRuntime.colliderRegistry = api;
})();
