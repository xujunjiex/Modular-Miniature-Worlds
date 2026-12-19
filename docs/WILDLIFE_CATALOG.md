# 光坂町公共动物动作资产速查目录（WILDLIFE_CATALOG）

> 自动生成自 `core/wildlife/manifest.json`（**7 生态包 / 20 刷点组**）。
> 在 `zones/<id>/zone.meta.json` 的 `wildlifeSpawns` 数组中写入 `spawnKey` 即可按需加载对应物种包。
> 仅在需要修改动物建模/动作时，再打开对应的单个 `core/wildlife/species/<pack>.js` 文件。

### 三类生态运动合同
- **`ground_waypoints`**：地面安全路点网 + 点间随机抽选 + 原地随机动作 + 轻量静态碰撞盒避让 & 卡死自救
- **`water_zone`**：水域安全多边形/椭圆内平滑随机游动 + 岸边歇息
- **`air_perch`**：栖息锚点（电线/木桩/洞口）+ 平滑闭合椭圆航线 + 轻微随机高度扰动

## `mammals_pets` — 宠物猫兔包 (`core/wildlife/species/mammals_pets.js`)

| `spawnKey` | 名称 | 运动模式 | 循环随机动作 | 交互动作 |
|---|---|---|---|---|
| `cat_calico` | 三花猫（全身骨骼精模） | `ground_waypoints` | 轻步巡游(`cat_prowl_walk`)、端坐张望(`cat_sit_watch`)、舔爪理毛(`cat_groom_paw`)、弓背伸懒腰(`cat_stretch_bow`)、揣手打盹(`cat_loaf_nap`) | 轻抚呼噜(`cat_pet_purr`)、炸毛弓背(`cat_startle_arch`)、翻肚皮撒娇(`cat_belly_roll`) |
| `cat_ginger` | 书店大橘猫（全身骨骼精模） | `ground_waypoints` | 轻步巡游(`cat_prowl_walk`)、端坐张望(`cat_sit_watch`)、舔爪理毛(`cat_groom_paw`)、弓背伸懒腰(`cat_stretch_bow`)、揣手打盹(`cat_loaf_nap`) | 轻抚呼噜(`cat_pet_purr`)、炸毛弓背(`cat_startle_arch`)、翻肚皮撒娇(`cat_belly_roll`) |
| `rabbit_daifuku` | 大福（奶油白·立耳兔） | `ground_waypoints` | 蹲跳巡游(`crouch_hop`)、后腿直立警戒(`stand_alert`)、前爪洗脸(`groom_face`)、低头觅食(`forage_nibble`)、团身打盹(`loaf_nap`) | 受惊冲刺(`flee_dash`) |
| `rabbit_kuri` | 栗子（浅棕·垂耳兔） | `ground_waypoints` | 蹲跳巡游(`crouch_hop`)、后腿直立警戒(`stand_alert`)、前爪洗脸(`groom_face`)、低头觅食(`forage_nibble`)、团身打盹(`loaf_nap`) | 受惊冲刺(`flee_dash`) |
| `rabbit_goma` | 芝麻（灰白花斑·立耳兔） | `ground_waypoints` | 蹲跳巡游(`crouch_hop`)、后腿直立警戒(`stand_alert`)、前爪洗脸(`groom_face`)、低头觅食(`forage_nibble`)、团身打盹(`loaf_nap`) | 受惊冲刺(`flee_dash`) |

## `mammals_wild` — 神社野兽包 (`core/wildlife/species/mammals_wild.js`)

| `spawnKey` | 名称 | 运动模式 | 循环随机动作 | 交互动作 |
|---|---|---|---|---|
| `fox` | 神社小狐狸（稻荷红狐） | `ground_waypoints` | 轻快巡山(`fox_trot_patrol`)、端坐倾听(`fox_sit_listen`)、梳理蓬尾(`fox_groom_tail`)、高跃扑雪(`fox_snow_pounce`)、蜷尾小憩(`fox_tail_sleep`) | 稻荷行礼(`fox_shrine_bow`)、欢快转圈(`fox_happy_spin`)、惊跃转身(`fox_startle_leap`) |

## `waterfowl` — 河岸水禽包 (`core/wildlife/species/waterfowl.js`)

| `spawnKey` | 名称 | 运动模式 | 循环随机动作 | 交互动作 |
|---|---|---|---|---|
| `duck` | 绿头鸭群（双只水陆两栖） | `water_zone` | 水面悠游(`swim_glide`)、扎头觅食(`dabble_dive`)、摇摆上岸(`waddle_walk`)、岸边小憩(`shore_sleep`) | 拍翅抖水(`wing_flap_shake`) |
| `duckling` | 幼年小黄鸭群（3 只萌雏） | `water_zone` | 列队跟随(`duckling_follow`)、啾啾鸣叫(`duckling_peep`)、小鸡啄水(`duckling_bob_dive`)、挤团贴贴(`duckling_huddle`) | 欢快跳水(`duckling_chirp_hop`) |
| `egret` | 河畔白鹭（涉水觅食+盘旋起飞） | `air_perch` | 浅滩漫步(`stalk_walk`)、单足静立(`one_leg_rest`)、闪电啄鱼(`strike_peck`) | 展翅盘旋起降(`soar_circle`) |

## `perching_birds` — 栖枝飞鸟包 (`core/wildlife/species/perching_birds.js`)

| `spawnKey` | 名称 | 运动模式 | 循环随机动作 | 交互动作 |
|---|---|---|---|---|
| `kingfisher` | 翡翠翠鸟（栖木+箭冲扎水） | `air_perch` | 栖枝轻晃(`perch_bob`)、翘尾点动(`tail_flick`)、悬停扫视(`hover_scan`) | 箭冲扎水(`arrow_dive`) |
| `sparrow_flock` | 电线小麻雀群 | `air_perch` | 栖枝轻晃(`perch_bob`)、歪头张望(`head_tilt`)、电线横跳(`wire_hop`)、蓬羽抖毛(`fluff_shake`) | 惊飞散开(`scatter_fly`)、触电坠落(`zapped_fall`) |
| `sparrow_hero` | 主角大麻雀（放声歌唱） | `air_perch` | 枝头瞭望(`hero_lookout`)、挺胸高歌(`hero_chest_sing`) | 惊飞散开(`scatter_fly`)、敏捷躲电(`electric_dodge`) |

## `sky_birds` — 天空群鸟包 (`core/wildlife/species/sky_birds.js`)

| `spawnKey` | 名称 | 运动模式 | 循环随机动作 | 交互动作 |
|---|---|---|---|---|
| `swallow` | 黄昏归巢家燕群（5 只家燕） | `air_perch` | 振翅滑翔巡飞(`flutter_loop`) | 黄昏加速掠过(`dusk_flyover`) |

## `aquatic` — 水生鱼螈包 (`core/wildlife/species/aquatic.js`)

| `spawnKey` | 名称 | 运动模式 | 循环随机动作 | 交互动作 |
|---|---|---|---|---|
| `river_fish` | 北岸溪鱼群 | `water_zone` | 水流悠游(`cruise_swim`)、悬停摆尾(`hover_pause`) | 疾速冲刺(`burst_dart`)、跃水冒泡(`surface_breach`) |
| `koi` | 光坂锦鲤（红白/昭和三色） | `water_zone` | 水流悠游(`cruise_swim`)、悬停摆尾(`hover_pause`) | 疾速冲刺(`burst_dart`)、跃水冒泡(`surface_breach`) |
| `salamander` | 溶洞蓝斑水蝾螈（6 骨精模） | `water_zone` | 外鳃轻颤(`gill_flutter`)、湿石慢爬(`laze_crawl`)、潜游摆尾(`water_swim`) | 吐泡打哈欠(`bubble_yawn`)、潜底躲避(`dive_hide`) |
| `underground_fish` | 地下溶洞暗河鱼 | `water_zone` | 水流悠游(`cruise_swim`)、悬停摆尾(`hover_pause`) | 受惊疾逃(`panic_dart`) |

## `insects_cave` — 昆虫与溶洞包 (`core/wildlife/species/insects_cave.js`)

| `spawnKey` | 名称 | 运动模式 | 循环随机动作 | 交互动作 |
|---|---|---|---|---|
| `butterflies` | 三渲二彩蝶群（4 变体） | `air_perch` | 振翅滑翔巡飞(`flutter_loop`)、螺旋双舞(`spiral_dance`)、落花合翅(`land_rest`) | 惊飞四散(`scatter_flutter`) |
| `dragonfly` | 三渲二蜻蜓群（3 变体） | `air_perch` | 悬停巡水(`hover_patrol`)、蜻蜓点水(`skim_water`)、停落芦苇(`reed_rest`) | 闪身疾避(`dart_evade`) |
| `bat` | 溶洞蝙蝠群（3 只真膜翼精模） | `air_perch` | 倒挂轻晃(`hang_sway`)、动耳窥探(`ear_twitch_peek`)、舒展膜翼(`wing_stretch`) | 惊起扑翼(`panic_flap`)、出洞盘旋(`bat_fly_away`) |
