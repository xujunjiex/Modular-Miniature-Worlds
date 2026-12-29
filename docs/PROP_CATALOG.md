# 光坂町静态公共资产速查目录（PROP_CATALOG）

> 自动生成自 `core/props/manifest.json`（**12 包 / 74 族 / 226 变体**）。
> **选型阶段只读本表，严禁全文读取 `core/props/*.js` 源码！** 仅在需要修改某包或新增损坏变体时，再打开对应的单个 `.js` 文件。
> 通用调用：`const { root, parts } = HKProps.<fnName>(zoneRoot, { variant, x, y, z, ry, scale, seed, weathering });`
> 使用某包资产后，必须在 `zones/<id>/zone.meta.json` 的 `propPacks` 中声明该包 ID。

## `atomic_food_drink` — 饮食与生鲜小件包 (`core/props/atomic_food_drink.js`)
_原子层饮食与生鲜小组件：瓶罐与牛乳组（9 款）、冷饮冰品、纯喫茶甜品、高精蔬果生鲜_

| 族 ID | 函数名 (`HKProps.*`) | 贴地 | 变体 (`variants`) | 说明 |
|---|---|---|---|---|
| `bottlesAndCans` | `buildBottlesAndCans` | `surface` | `comboScene`, `sakeBottle`, `ramuneBottle`, `sodaCan`, `coffeeCan`, `milkBottle` | 瓶罐与牛乳组（清酒 / 汽水 / 咖啡 / 光坂牛乳） |
| `frozenTreats` | `buildFrozenTreats` | `surface` | `comboScene`, `popsicle`, `iceCreamCup`, `iceCreamCone` | 昭和冷饮冰品（冰棍 / 纸杯 / 甜筒） |
| `cafeDessertSet` | `buildCafeDessertSet` | `surface` | `comboScene`, `pudding`, `shortcake`, `toast`, `thermos` | 纯喫茶甜品与餐具组（布丁 / 蛋糕 / 吐司 / 保温杯） |
| `produceItems` | `buildProduceItems` | `surface` | `comboScene`, `mikan`, `cabbage`, `apple`, `daikon`, `watermelon`, `carrot`, `eggplant`, `kabocha` | 昭和八百屋蔬果生鲜（8 品类：蜜柑 / 卷心菜 / 苹果 / 萝卜 / 西瓜 / 胡萝卜 / 茄子 / 南瓜） |

## `containers_debris` — 容器与日常小件包 (`core/props/containers_debris.js`)
_底层通用容器与日常仓储小件：箱筐储液箱、桶锥垃圾箱、酒窖橡木桶/珈琲豆袋、清扫工具/废纸回收、街角生活散件_

| 族 ID | 函数名 (`HKProps.*`) | 贴地 | 变体 (`variants`) | 说明 |
|---|---|---|---|---|
| `cratesAndBoxes` | `buildCratesAndBoxes` | `ground` | `comboScene`, `woodCrate`, `beerCrate`, `cardboardBox`, `produceCrate`, `jerryCan`, `milkBox` | 箱筐与储液箱（6 款·复用牛乳/蔬果） |
| `utilityBins` | `buildUtilityBins` | `ground` | `comboScene`, `trashBin`, `trafficCone`, `hollowBucket`, `streetBin`, `polyBin`, `oilDrum` | 桶锥 / 分类垃圾箱 / 油桶（6 款） |
| `cellarStorageItems` | `buildCellarStorageItems` | `ground` | `comboScene`, `standingBarrel`, `horizontalBarrel`, `burlapSack` | 酒窖仓储单品（橡木酒桶 / 珈琲豆袋） |
| `cleaningAndPaper` | `buildCleaningAndPaper` | `ground` | `comboScene`, `soapNet`, `woodenMop`, `scrubBrush`, `newspaper`, `paperWad`, `cardboardPile` | 清扫工具与废纸回收（6 款小件） |
| `debrisScatter` | `buildDebrisScatter` | `ground` | `comboScene`, `bookStack`, `umbrella`, `pottedPlant`, `tire`, `fireExtinguisher`, `mailLetter` | 街角生活散件（旧书堆 / 塑料伞 / 花盆 / 轮胎 / 灭火器 / 信封） |

## `foliage_erosion` — 废土生态侵蚀包 (`core/props/foliage_erosion.js`)
_光坂町默认常驻画风基因：攀墙/悬垂藤蔓、地表草蕨灌木、荧光菌菇群、破砖/外露钢筋_

| 族 ID | 函数名 (`HKProps.*`) | 贴地 | 变体 (`variants`) | 说明 |
|---|---|---|---|---|
| `wallVinesAndIvy` | `buildWallVinesAndIvy` | `wall` | `wallClimber`, `hangingCurtain`, `cornerWrap`, `witheredLattice`, `blossomCascade` | 攀墙与悬垂藤蔓类（含花簇垂藤） |
| `groundFlora` | `buildGroundFlora` | `ground` | `wildShrub`, `fern`, `grassTuft`, `dandelion`, `moss`, `wildflowerMeadow` | 地表植被类（灌木 / 蕨类 / 野草 / 蒲公英 / 青苔 / 野花丛） |
| `bioMushrooms` | `buildBioMushrooms` | `ground` | `cluster`, `shelfBracket`, `bellLantern`, `sporeLog` | 幽微荧光菌菇群 |
| `bioWaterweed` | `buildBioWaterweed` | `ground` | `kelpRibbon`, `fanFrond`, `driftingCurtain` | 水下冷青蓝荧光水草丛 |
| `bioWaterLily` | `buildBioWaterLily` | `water` | `moonLotus`, `amberDew` | 水面夜光睡莲簇 |
| `fireflySwarm` | `buildFireflySwarm` | `ground` | `meadow`, `canopy`, `ruinCorner`, `caveSpores` | 夏夜萤火虫群（含配套微光与点击惊散交互） |
| `heroTrees` | `buildHeroTrees` | `ground` | `ginkgo`, `pine`, `deadTree`, `sakura`, `autumnMaple` | 英雄树种（古银杏 / 苍松 / 枯死老树 / 老樱树 / 红枫） |
| `riverbankProps` | `buildRiverbankProps` | `ground` | `driftwood`, `reedClump`, `susukiClump`, `wildRoseBush`, `lilyPadCluster` | 水岸自然小件（漂流木 / 芦苇丛 / 芒草丛 / 野蔷薇灌木 / 睡莲叶簇） |
| `landscapeRocks` | `buildLandscapeRocks` | `ground` | `mossBoulder`, `landslideRock`, `rubbleStone` | 自然景观岩石（青苔巨石 / 塌方棱角巨岩） |

## `street_municipal` — 市政街具包 (`core/props/street_municipal.js`)
_室外道路高频标配：管状护栏、木钢长椅、铁丝网围栏、断电路灯/站牌/警示牌_

| 族 ID | 函数名 (`HKProps.*`) | 贴地 | 变体 (`variants`) | 说明 |
|---|---|---|---|---|
| `guardrail` | `buildGuardrail` | `ground` | `standard`, `linkedRun`, `curvedEnd`, `waveBeam`, `waveBeamRun` | 市政管状护栏 |
| `highwayLamp` | `buildHighwayLamp` | `ground` | `standard`, `abandoned` | 公路高杆悬臂路灯（原版 / 废弃偶闪） |
| `bridgeBeacon` | `buildBridgeBeacon` | `ground` | `railTruss`, `pierWarning` | 铁桥慢闪暗红警示航标灯 |
| `parkBench` | `buildParkBench` | `ground` | `classicIron`, `concreteBase`, `backless` | 昭和木钢长椅 |
| `chainFence` | `buildChainFence` | `ground` | `standard`, `barbedTop`, `lowGuard` | 昭和铁丝网围栏 |
| `streetPost` | `buildStreetPost` | `ground` | `streetLamp`, `busStop`, `warningSign` | 断电路灯 / 站牌 / 警示牌 |
| `vendingMachine` | `buildVendingMachine` | `ground` | `drinkTall`, `retroBox` | 断电自动贩卖机 |
| `streetLandmarks` | `buildStreetLandmarks` | `ground` | `convexMirror`, `postBoxRound`, `postBoxSquare`, `fireHydrant`, `roadBollard`, `streetPlanter` | 街角标志设施（凸面镜 / 邮筒 / 消火栓 / 防撞柱 / 街边花坛） |
| `phoneBooth` | `buildPhoneBooth` | `ground` | `greenGlass`, `openHood` | 昭和旧式公用电话亭 |
| `roadSurfaceProps` | `buildRoadSurfaceProps` | `ground` | `manholeRound`, `drainGrate` | 路面井盖与排水件 |
| `trafficSignal` | `buildTrafficSignal` | `ground` | `standard` | 日式街角交通信号灯（精修版） |
| `retroSignboard` | `buildRetroSignboard` | `ground` | `kissaNeon`, `kawamatsuriPoster`, `subwayPylon`, `busStop`, `cafeSign`, `storefront` | 主场景昭和招牌与站牌组（6 款原版） |
| `newsKiosk` | `buildNewsKiosk` | `ground` | `standard` | 昭和街角报刊亭 |

## `vehicles_mobility` — 载具与移动器械包 (`core/props/vehicles_mobility.js`)
_昭和街角、商店街与工地高频载具：4 款通勤自行车、超市手推车/提篮、平板/独轮手推车_

| 族 ID | 函数名 (`HKProps.*`) | 贴地 | 变体 (`variants`) | 说明 |
|---|---|---|---|---|
| `bicycle` | `buildBicycle` | `ground` | `mamachari`, `roadClassic`, `deliveryBike`, `kidsBike` | 昭和通勤旧自行车（4 款） |
| `shoppingCart` | `buildShoppingCart` | `ground` | `cartStandard`, `handBasket`, `basketStack` | 超市金属手推车 / 手提篮 |
| `handTruck` | `buildHandTruck` | `ground` | `flatCart`, `sackTruck`, `wheelbarrow` | 杂货 / 工地手推车（3 款） |
| `vintageCar` | `buildVintageCar` | `ground` | `sedan`, `sedanWasteland` | 昭和复古旧轿车（完整/废土双变体） |

## `interior_furnishings` — 室内家具与昭和旧物包 (`core/props/interior_furnishings.js`)
_教室、喫茶店、和室与杂货店全套室内件：5 款桌案柜台、6 款椅凳沙发、5 款柜架、8 款断电昭和旧家电_

| 族 ID | 函数名 (`HKProps.*`) | 贴地 | 变体 (`variants`) | 说明 |
|---|---|---|---|---|
| `tablesAndDesks` | `buildTablesAndDesks` | `ground` | `schoolDesk`, `workBench`, `cafeTable`, `kotatsuLow` | 桌案类（4 款） |
| `seating` | `buildSeating` | `ground` | `woodChair`, `foldingChair`, `cafeStool`, `schoolChair`, `retroSofa`, `pianoStool` | 椅凳与卡座沙发（6 款） |
| `shelvingAndStorage` | `buildShelvingAndStorage` | `ground` | `bookshelf`, `libraryBookshelf`, `cabinet`, `steelRack`, `lockerUnit`, `displayShelf`, `shopCounter` | 柜架与储物（7 款） |
| `retroAppliances` | `buildRetroAppliances` | `surface` | `woodRadio`, `bankerLamp`, `wallClock`, `pendantLamp`, `crtTV`, `deskFan`, `rotaryPhone`, `keroseneHeater` | 昭和断电旧家电（8 款） |
| `oldPiano` | `buildOldPiano` | `ground` | `upright` | 昭和立式旧钢琴 |
| `chestFreezer` | `buildChestFreezer` | `ground` | `shopFreezer` | 商店卧式玻璃冰柜（复用冷饮/饮料小组件） |
| `cafeShowcase` | `buildCafeShowcase` | `ground` | `cafe` | 纯喫茶甜品冷藏展示柜（复用甜点小组件） |

## `industrial_infra` — 工业基建与建筑外挂包 (`core/props/industrial_infra.js`)
_工地、铁道、后巷与建筑外立面高频构件：涵管、管阀配电箱、空调外机、煤气钢瓶/落水管、电线杆与工务围挡_

| 族 ID | 函数名 (`HKProps.*`) | 贴地 | 变体 (`variants`) | 说明 |
|---|---|---|---|---|
| `concretePipes` | `buildConcretePipes` | `ground` | `single`, `pyramid3` | 钟口水泥涵管（单管 / 三管叠堆） |
| `pipesAndValves` | `buildPipesAndValves` | `ground` | `valveAssembly`, `breakerBox`, `wallMeterBox` | 工业管阀 / 配电箱 / 壁挂表箱 |
| `acOutdoorUnit` | `buildAcOutdoorUnit` | `ground` | `floorSingle`, `stackedDouble`, `wallBracket` | 昭和空调外机（落地 / 双层 / 壁挂） |
| `wallUtilities` | `buildWallUtilities` | `ground` | `propaneTwin`, `drainPipeSet`, `rooftopVent` | 外墙煤气钢瓶 / 落水管 / 屋顶排烟 |
| `utilityPole` | `buildUtilityPole` | `ground` | `concretePole`, `woodPole` | 日式电线杆与柱上变压器 |
| `railAndWorkYard` | `buildRailAndWorkYard` | `ground` | `toolBox`, `woodSleeper`, `cableReel`, `workBarrier` | 工务构件（工具箱 / 枕木 / 线盘 / 施工围挡） |

## `park_playground` — 公园游乐设施包 (`core/props/park_playground.js`)
_公园与展望台纯游乐设施单体：破损双人秋千架、锈蚀儿童滑梯、投币双筒望远镜_

| 族 ID | 函数名 (`HKProps.*`) | 贴地 | 变体 (`variants`) | 说明 |
|---|---|---|---|---|
| `parkSwing` | `buildParkSwing` | `ground` | `doubleSwing` | 公园破损双人秋千架 |
| `parkSlide` | `buildParkSlide` | `ground` | `metalSlide` | 锈蚀儿童滑梯 |
| `coinTelescope` | `buildCoinTelescope` | `ground` | `overlook` | 展望台投币双筒望远镜 |

## `shrine_heritage` — 里山神社与石造物包 (`core/props/shrine_heritage.js`)
_里山神社参道与山林石造物单体：明神朱红鸟居、日式石灯笼、神社绘马架、莲座地藏与蹲坐狛狐_

| 族 ID | 函数名 (`HKProps.*`) | 贴地 | 变体 (`variants`) | 说明 |
|---|---|---|---|---|
| `toriiGate` | `buildToriiGate` | `ground` | `myojin` | 明神朱红鸟居 |
| `stoneLantern` | `buildStoneLantern` | `ground` | `standing` | 日式石灯笼 |
| `emaRack` | `buildEmaRack` | `ground` | `shrineEma` | 神社绘马架 |
| `jizoAndFox` | `buildJizoAndFox` | `ground` | `jizoShrine`, `komainuFox` | 莲座地藏小龛与蹲坐狛狐 |
| `stoneStairs` | `buildStoneStairs` | `ground` | `curvedPath` | 山道风化石阶（逐级 climbable OBB） |

## `station_campus` — 车站与校园设施单体包 (`core/props/station_campus.js`)
_车站月台与分校校园专有单体设施：校园公告栏、双面时钟塔、投币闸机与售票机、广播号角、驾驶操纵台_

| 族 ID | 函数名 (`HKProps.*`) | 贴地 | 变体 (`variants`) | 说明 |
|---|---|---|---|---|
| `noticeBoard` | `buildNoticeBoard` | `ground` | `school`, `town` | 昭和木质公告栏 |
| `schoolClockTower` | `buildSchoolClockTower` | `ground` | `campusClock` | 校庭双面机械时钟塔 |
| `stationGateAndTicket` | `buildStationGateAndTicket` | `ground` | `ticketGate`, `ticketMachine` | 地下铁改札闸机与售票机 |
| `paHornSpeaker` | `buildPaHornSpeaker` | `ground` | `wallHorn`, `parkPole` | 昭和广播号角与防灾电线杆 |
| `trainControlDesk` | `buildTrainControlDesk` | `ground` | `subwayCab` | 昭和地下铁驾驶操纵台 |
| `campusStationery` | `buildCampusStationery` | `surface` | `teacupSaucer`, `penCup`, `deskCalendar`, `lessonLedger`, `schoolTextbook` | 教职员室与教室便携文具餐具组 |
| `uwabakiShoes` | `buildUwabakiShoes` | `ground` | `redToe`, `blueToe` | 高精日式校园室内鞋（上履き） |
| `sportsEquipmentBox` | `buildSportsEquipmentBox` | `ground` | `schoolChest` | 真中空可开合昭和小学体育用具箱 |
| `campusSportsGear` | `buildCampusSportsGear` | `ground` | `chalkLineCart`, `volleyball`, `relayBaton` | 操场体育器材组（石灰划线车 / 排球 / 接力棒） |

## `water_facilities` — 💧 水体设施与微水景包 (`core/props/water_facilities.js`)
_统一接入三渲二物理水体（HKProps.Water v1.1）的滨水设施、饮水排水与庭院微水景资产_

| 族 ID | 函数名 (`HKProps.*`) | 贴地 | 变体 (`variants`) | 说明 |
|---|---|---|---|---|
| `woodenRowboat` | `buildWoodenRowboat` | `water` | `riverWasen` | 昭和河道和船木舟与系泊桩 |
| `chozubachi` | `buildChozubachi` | `ground` | `bambooBasin` | 竹笕细水流手水舍 |
| `waterPumpWell` | `buildWaterPumpWell` | `ground` | `castIronPump` | 手压铸铁老水井与排水池 |
| `parkDrinkingFountain` | `buildParkDrinkingFountain` | `ground` | `terrazzoDual` | 昭和公园圆弧水磨石直饮水台 |
| `gardenStandpipe` | `buildGardenStandpipe` | `ground` | `dualTapStandpipe` | 日式红砖立水栓与浇花软管盘 |
| `rainwaterBarrelSet` | `buildRainwaterBarrelSet` | `ground` | `eaveCollector` | 昭和屋檐天沟雨水收集桶站 |
| `bioFish` | `buildBioFish` | `water` | `caveGhost`, `goldenKoi` | 溶洞发光水生小鱼 |

## `composite_assemblies` — 🧩 大型复合场景资产组 (`core/props/composite_assemblies.js`)
_多组件拼装的场景级组合设施（均声明 uses 依赖清单与主场景坐标）_

| 族 ID | 函数名 (`HKProps.*`) | 贴地 | 变体 (`variants`) | 说明 |
|---|---|---|---|---|
| `cellarBarrelStack` | `buildCellarBarrelStack` | `ground` | `coffeeCellar` | 地下室酒窖储物组合 |
| `schoolWashbasin` | `buildSchoolWashbasin` | `ground` | `concreteTrough` | 4 龙头瓷砖户外洗手池（复合设施组） |
