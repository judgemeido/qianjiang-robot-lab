import type { GameId } from './game-interface';

export interface CodexEntry {
  id: string;
  gameId: GameId;
  title: string;
  category: string;
  realParam: string;
  summary: string;
  inGameLink: string;
  diagramSvg: string;
}

export const CODEX_ENTRIES: CodexEntry[] = [
  // ---- 01 钱江潮跃 (qiantang-parkour) ----
  {
    id: 'qt-qdd-actuator',
    gameId: 'qiantang-parkour',
    title: '准直驱 QDD 关节电机与高反驱透明度',
    category: '足式驱动',
    realParam: '减速比 6:1–9:1 ｜ 峰值扭矩 120–360 N·m ｜ 毫秒级力控',
    summary: '杭州工业四足机器狗采用低减速比行星齿轮配合高扭矩密度外转子电机的 QDD 方案，落地瞬间可将巨大冲击动能反向回馈驱动器而不断齿，同时瞬间爆发跃障推力。',
    inGameLink: '钱塘江堤跑酷中长按蓄力起跳即激发 QDD 峰值扭矩输出，落地瞬间下压吸能不会“硬磕”减速。',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><circle cx="78" cy="45" r="24" fill="#102235" stroke="#2dd4bf" stroke-width="2.2"/><circle cx="78" cy="45" r="10" fill="#1e3a5f" stroke="#fbbf24" stroke-width="2"/><path d="M106 45 L154 24 L198 62" fill="none" stroke="#cbd5e1" stroke-width="5" stroke-linecap="round"/><circle cx="154" cy="24" r="5" fill="#2dd4bf"/><text x="166" y="26" fill="#99f6e4" font-size="10" font-family="monospace">QDD 6:1 行星</text><text x="166" y="76" fill="#fde68a" font-size="10" font-family="monospace">τ_max 360 N·m</text></svg>`,
  },
  {
    id: 'qt-slip-model',
    gameId: 'qiantang-parkour',
    title: 'SLIP 弹簧倒立摆弹性储能与步态回弹',
    category: '奔跑动力学',
    realParam: '弹性储能回收率 45%–62% ｜ 腾空-触地能量循环',
    summary: '仿生四足奔跑可抽象为“弹簧负载倒立摆(SLIP)”：触地前半段腿部屈曲吸收竖直动能转化为虚拟弹簧势能，后半段蹬伸将其释放为前冲动能。',
    inGameLink: '在落地瞬间按下 S/↓ 匹配地面冲击触发“完美弹性回弹”，瞬间恢复加速脉冲，把身后一线大潮远远甩开！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><path d="M24 72 L256 72" stroke="#475569" stroke-width="2"/><path d="M36 28 Q84 72 132 24 T238 26" fill="none" stroke="#2dd4bf" stroke-width="2.2" stroke-dasharray="4 3"/><circle cx="132" cy="26" r="8" fill="#fbbf24"/><path d="M132 34 L126 44 L138 52 L126 60 L132 70" fill="none" stroke="#38bdf8" stroke-width="2.2"/><text x="150" y="54" fill="#7dd3fc" font-size="10" font-family="monospace">k·Δx² 弹性回弹</text></svg>`,
  },
  {
    id: 'qt-rl-foothold',
    gameId: 'qiantang-parkour',
    title: '强化学习盲踩抗滑移与极限越障',
    category: '具身强化学习',
    realParam: '仿真域随机化 4096 并行环境 ｜ 200 Hz 策略推理',
    summary: '在潮湿堤岸与高低不平防浪墩上，仅靠视觉会受水雾遮挡。端到端强化学习策略让机器狗凭本体关节编码器与 IMU，在 5 毫秒内动态调整落脚点稳住车身。',
    inGameLink: '连续踩准潮汐防浪墩并利用冲刺撞碎水幕障碍，连击越高 RL 步态响应越丝滑！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><rect x="26" y="54" width="54" height="22" rx="3" fill="#1e293b" stroke="#38bdf8"/><rect x="112" y="38" width="54" height="38" rx="3" fill="#1e293b" stroke="#2dd4bf"/><rect x="198" y="48" width="54" height="28" rx="3" fill="#1e293b" stroke="#fbbf24"/><path d="M52 48 Q84 12 138 32 Q170 10 224 42" fill="none" stroke="#2dd4bf" stroke-width="2.2"/><text x="92" y="20" fill="#fde68a" font-size="10" font-family="monospace">RL 200Hz 落足规划</text></svg>`,
  },

  // ---- 02 西湖武韵 (wulin-kungfu) ----
  {
    id: 'wl-wbc-balance',
    gameId: 'wulin-kungfu',
    title: '全身动力学控制 WBC 与质心角动量守恒',
    category: '人形运控',
    realParam: 'QP 实时优化 500–1000 Hz ｜ 30+ 自由度协同',
    summary: '全尺寸人形机器人踢腿、格挡时若只管单条手臂会立刻翻倒。全身控制器(WBC)将上肢发力、躯干反旋与脚底反作用力统一求解，确保角动量平衡不倒。',
    inGameLink: '西湖武台对弈中，精准弹反对手高/中/低三路来招时，躯干自动反向卸力并瞬间蓄满反击窗口！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><circle cx="110" cy="20" r="7" fill="#e2ecf8"/><path d="M110 28 L110 52 M110 34 L144 26 M110 34 L84 44 M110 52 L96 78 M110 52 L148 44" stroke="#cbd5e1" stroke-width="3.5" stroke-linecap="round"/><circle cx="110" cy="44" r="5" fill="#2dd4bf"/><path d="M110 44 L110 78" stroke="#fbbf24" stroke-width="1.8" stroke-dasharray="3 2"/><text x="158" y="38" fill="#99f6e4" font-size="10" font-family="monospace">WBC 角动量守恒</text><text x="158" y="58" fill="#fde68a" font-size="10" font-family="monospace">CoM 稳落支撑脚</text></svg>`,
  },
  {
    id: 'wl-retargeting',
    gameId: 'wulin-kungfu',
    title: 'Sim-to-Real 人类动作捕捉重定向技术',
    category: '模仿学习',
    realParam: '动作映射误差 < 2.5° ｜ 支持武术回旋踢与太极云手',
    summary: '杭州人形机器人之所以能学会武术回旋踢与春晚秧歌，核心在于将人类动捕骨骼按关节限位与质量分布重定向到机器人模型，再经强化学习对齐物理可行性。',
    inGameLink: '弹反破防后可流畅衔接 J(直拳) -> K(回旋踢) -> L(太极崩劲) 三段连招，体验全自主武术动作链！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><rect x="22" y="18" width="84" height="54" rx="8" fill="#0d1e33" stroke="#38bdf8"/><rect x="174" y="18" width="84" height="54" rx="8" fill="#0d1e33" stroke="#2dd4bf"/><path d="M112 45 L168 45" stroke="#fbbf24" stroke-width="2.4"/><polygon points="170,45 160,40 160,50" fill="#fbbf24"/><text x="34" y="48" fill="#7dd3fc" font-size="10" font-family="monospace">人类武术动捕</text><text x="184" y="48" fill="#99f6e4" font-size="10" font-family="monospace">机器人关节力矩</text></svg>`,
  },
  {
    id: 'wl-thermal-torque',
    gameId: 'wulin-kungfu',
    title: '高爆发关节电机温升包线与热保护',
    category: '电驱动系统',
    realParam: '绕组铜损 P = I²R ｜ 连续扭矩约为峰值扭矩 35%',
    summary: '出拳与跳跃瞬间的峰值电流会产生急剧焦耳热。工程级人形机器人必须实时估算定子温升，高爆发连招后须短暂回气散热，避免触发过温限流保护。',
    inGameLink: '紧盯左下“关节热负荷”表：盲目狂按重击会触发过热僵直；通过精准弹反不仅零温升，还能快速冷却电机！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><rect x="28" y="34" width="224" height="22" rx="11" fill="#0f1b2e" stroke="#475569"/><rect x="31" y="37" width="136" height="16" rx="8" fill="#2dd4bf"/><rect x="167" y="37" width="52" height="16" rx="4" fill="#fb7185"/><text x="34" y="24" fill="#99f6e4" font-size="10" font-family="monospace">安全连续区 &lt; 75°C</text><text x="164" y="74" fill="#fda4af" font-size="10" font-family="monospace">峰值过热限流</text></svg>`,
  },

  // ---- 03 黄龙球王 (huanglong-soccer) ----
  {
    id: 'hl-holonomic-gait',
    gameId: 'huanglong-soccer',
    title: '四足全向横移步态与急停变向力控',
    category: '竞技运控',
    realParam: '全向速度 v_x, v_y, ω_z 独立解耦 ｜ 急停制动 < 0.35 s',
    summary: '在黄龙体育场机器人足球对抗中，四足机器狗无须像汽车一样转弯掉头，可通过四腿侧摆与髋外展关节实现任意角度横移卡位与闪电折返抢断。',
    inGameLink: 'WASD 全向高速抢点并按 Shift 爆发冲刺抢断，随时侧向滑步切入传球线路完成绝杀！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><circle cx="140" cy="45" r="24" fill="#0d262b" stroke="#34d399" stroke-width="2"/><path d="M140 12 L140 24 M140 66 L140 78 M104 45 L116 45 M164 45 L176 45" stroke="#2dd4bf" stroke-width="2.4"/><circle cx="140" cy="45" r="7" fill="#fbbf24"/><text x="184" y="38" fill="#86efac" font-size="10" font-family="monospace">vx / vy 全向横移</text><text x="184" y="58" fill="#fde68a" font-size="10" font-family="monospace">0.35s 急停折返</text></svg>`,
  },
  {
    id: 'hl-kick-magnus',
    gameId: 'huanglong-soccer',
    title: '蓄力射门冲量控制与马格努斯香蕉球',
    category: '碰撞力学',
    realParam: '射门初速 8–14 m/s ｜ 侧向自旋产生马格努斯偏转力 F_M',
    summary: '浙江大学 RoboCup 冠军级机器人射门不仅靠高冲量踢球机构，还能结合机器狗切向侧移速度赋予足球强烈侧旋，在空中划出绕过门将的香蕉球弧线。',
    inGameLink: '带球横移时按住 Space/左键蓄满力松手，即可踢出带强烈霓虹旋转弧线的“钱塘世界波”！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><circle cx="52" cy="60" r="10" fill="#fbbf24"/><path d="M62 58 Q145 14 236 42" fill="none" stroke="#34d399" stroke-width="2.5" stroke-dasharray="5 3"/><polygon points="242,44 232,37 234,48" fill="#34d399"/><text x="108" y="24" fill="#99f6e4" font-size="10" font-family="monospace">F_M = S·(ω × v) 香蕉弧线</text></svg>`,
  },
  {
    id: 'hl-robocup-role',
    gameId: 'huanglong-soccer',
    title: 'RoboCup 多机动态角色分配与传切协同',
    category: '群体博弈',
    realParam: '每 20 ms 重算攻防角色 ｜ 守门员/后卫/前锋实时换位',
    summary: '多台机器狗同场踢球必须避免“一窝蜂抢球”：决策层基于球速矢量、射门夹角与队友空位实时分配控球手、接应前锋与门将角色。',
    inGameLink: '2v2/3v3 赛场中可按 E 磁吸停球或呼叫蓝方 AI 队友精准直塞传球，打出教科书式二过一配合！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><circle cx="64" cy="62" r="10" fill="#38bdf8"/><circle cx="150" cy="24" r="10" fill="#34d399"/><circle cx="222" cy="46" r="7" fill="#fbbf24"/><path d="M74 56 L140 28 L214 44" fill="none" stroke="#99f6e4" stroke-width="2" stroke-dasharray="4 3"/><text x="82" y="76" fill="#bae6fd" font-size="10" font-family="monospace">动态角色分工 · 二过一传切</text></svg>`,
  },

  // ---- 04 云栖突围 (yunqi-arena) ----
  {
    id: 'yq-dwa-evade',
    gameId: 'yunqi-arena',
    title: '动态窗口法（DWA）高机动闪避与弹道预判',
    category: '自主避障',
    realParam: '规划周期 10 ms ｜ 在线采样速度空间 (v, ω) 避险',
    summary: '面对四面涌来的失控测试靶车与高速光弹，具身人形机利用动态窗口法在当前加速度极限内评估数百条短时逃逸轨迹，瞬间切入安全走廊。',
    inGameLink: '在云栖全息试炼场用 WASD 灵活走位，危急时刻按 Space 触发带无敌帧的相位冲刺穿越弹幕！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><circle cx="60" cy="45" r="10" fill="#a78bfa"/><circle cx="164" cy="34" r="12" fill="#fb7185" opacity="0.65"/><circle cx="168" cy="66" r="10" fill="#fb7185" opacity="0.65"/><path d="M70 45 Q116 14 224 22" fill="none" stroke="#2dd4bf" stroke-width="2.4"/><path d="M70 45 Q118 52 152 38" fill="none" stroke="#fb7185" stroke-dasharray="3 3"/><text x="130" y="82" fill="#99f6e4" font-size="10" font-family="monospace">DWA 实时优选无碰逃逸轨迹</text></svg>`,
  },
  {
    id: 'yq-ricochet-reflex',
    gameId: 'yunqi-arena',
    title: '全向激光反射解算与磁暴反制闭环',
    category: '具身感知',
    realParam: '入射角 = 反射角几何求交 ｜ 360° 电磁脉冲反射盾',
    summary: '人形机借助场馆三维边界建模，可提前算出动能脉冲弹经金属护墙折射后的二次命中路径，并通过 360° 电磁反冲波将来袭光弹原路弹反！',
    inGameLink: '瞄准墙面打出“墙壁弹射反弹球”绕后击破重甲靶车，按 E 释放 360° 磁暴震退围攻并反弹敌弹！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><line x1="20" y1="16" x2="260" y2="16" stroke="#38bdf8" stroke-width="3"/><path d="M46 68 L138 18 L226 64" fill="none" stroke="#fbbf24" stroke-width="2.4"/><circle cx="228" cy="64" r="9" fill="#fb7185"/><text x="86" y="76" fill="#fde68a" font-size="10" font-family="monospace">墙面弹射 θ_i = θ_r 绕后击破</text></svg>`,
  },
  {
    id: 'yq-online-rl',
    gameId: 'yunqi-arena',
    title: '端侧在线元学习与实时技能进化',
    category: '具身智能',
    realParam: '端侧算力 100+ TOPS ｜ 局内技能树毫秒热加载',
    summary: '现代杭州具身人形平台内置高算力边缘 AI 模组，可在任务执行过程中持续采集实战经验并实时热加载更强运动与战术子策略。',
    inGameLink: '击毁失控靶机拾取算力核心升级！按 1/2/3 选择多重散射、超级弹射或雷霆磁暴，体验越战越猛的爽感！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><rect x="28" y="24" width="60" height="42" rx="8" fill="#1e1b4b" stroke="#a78bfa"/><rect x="110" y="24" width="60" height="42" rx="8" fill="#132e3b" stroke="#2dd4bf"/><rect x="192" y="24" width="60" height="42" rx="8" fill="#3a230b" stroke="#fbbf24"/><text x="41" y="49" fill="#ddd6fe" font-size="10">三连弹</text><text x="123" y="49" fill="#99f6e4" font-size="10">超弹射</text><text x="205" y="49" fill="#fde68a" font-size="10">雷霆盾</text></svg>`,
  },

  // ---- 05 大莲花律动 (lotus-beat) ----
  {
    id: 'lb-time-sync',
    gameId: 'lotus-beat',
    title: '集群亚毫秒时钟同步与舞台动作对齐',
    category: '群演协同',
    realParam: 'PTP/UWB 同步误差 < 1 ms ｜ 16+ 人形集群零错拍',
    summary: '春晚爆火的杭州人形机器人方阵之所以整齐划一，依靠高精度时间同步协议让每台机器人的步态相位与音乐节拍误差控制在 1 毫秒以内。',
    inGameLink: '在杭州奥体“大莲花”舞台随五声电音节拍按下 D/F/J/K，连续 Perfect 命中即可点亮全方阵霓虹手绢与水幕！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><line x1="24" y1="45" x2="256" y2="45" stroke="#334155" stroke-width="2"/><circle cx="64" cy="45" r="7" fill="#2dd4bf"/><circle cx="116" cy="45" r="7" fill="#38bdf8"/><circle cx="168" cy="45" r="7" fill="#fbbf24"/><circle cx="220" cy="45" r="7" fill="#f472b6"/><text x="68" y="24" fill="#99f6e4" font-size="10" font-family="monospace">Δt &lt; 1.0 ms 全阵同频</text></svg>`,
  },
  {
    id: 'lb-mpc-acro',
    gameId: 'lotus-beat',
    title: '模型预测控制 MPC 与高频手绢抛接特技',
    category: '动态特技',
    realParam: '预测时域 0.5 s ｜ 手腕旋转角速度 > 12 rad/s',
    summary: '高速甩转江南丝绸手绢并完成同步下蹲跳跃，需要模型预测控制(MPC)提前半秒计算下一拍的足底反力与手腕陀螺效应，防止动作切换时失衡。',
    inGameLink: '连击达到 12 以上自动激活“大莲花璀璨时刻(Fever)”，方阵执行高难度同步跃转，得分翻倍！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><circle cx="92" cy="45" r="24" fill="rgba(244,114,182,0.18)" stroke="#f472b6" stroke-width="2" stroke-dasharray="6 4"/><circle cx="92" cy="45" r="5" fill="#fbbf24"/><path d="M132 62 Q178 14 238 42" fill="none" stroke="#2dd4bf" stroke-width="2.4"/><text x="142" y="72" fill="#f9a8d4" font-size="10" font-family="monospace">MPC 预测轨迹 + 旋绢</text></svg>`,
  },
  {
    id: 'lb-zmp-rhythm',
    gameId: 'lotus-beat',
    title: '高频换步下的零力矩点 ZMP 动态稳定',
    category: '双足平衡',
    realParam: '步频 2.0–3.2 Hz ｜ 脚底压力中心 CoP 实时闭环',
    summary: '双足机器人在快节奏换步时，惯性力矩会使零力矩点(ZMP)急剧向脚掌边缘移动。控制器通过踝关节微调与髋部横摆将 ZMP 牢牢锁在脚底支撑包络内。',
    inGameLink: '切勿抢拍乱按！漏拍或误触会导致方阵姿态抖动、同步率下降，稳稳踩准判定线即可满星演出！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><rect x="64" y="26" width="52" height="38" rx="8" fill="#13253c" stroke="#38bdf8"/><rect x="164" y="26" width="52" height="38" rx="8" fill="#13253c" stroke="#38bdf8"/><path d="M90 45 Q140 24 190 45" fill="none" stroke="#fbbf24" stroke-width="2.2"/><circle cx="140" cy="35" r="5" fill="#34d399"/><text x="98" y="80" fill="#86efac" font-size="10" font-family="monospace">ZMP 左右支撑脚平滑转移</text></svg>`,
  },

  // ---- 06 飞来攀岩 (feilai-climb) ----
  {
    id: 'fl-support-poly',
    gameId: 'feilai-climb',
    title: '四足静力学支撑多边形与重心投影稳定',
    category: '攀爬静力学',
    realParam: '三足支撑三角形包含质心投影 CoM ｜ 稳定裕度 SM > 15%',
    summary: '四足机器狗在灵隐飞来峰岩壁上抬起任意一只脚迈向新岩点时，其余三只着壁机械爪构成的三角形必须牢牢包住机身质心投影，否则会产生倾覆力矩滑坠。',
    inGameLink: '开启原理剖视(V)可见实时翠绿支撑多边形与质心圆点：每次只移动一只机械爪，确保质心留在安全区内稳步登顶！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><polygon points="74,20 198,26 142,74" fill="rgba(52,211,153,0.18)" stroke="#34d399" stroke-width="2"/><circle cx="138" cy="42" r="5.5" fill="#fbbf24"/><circle cx="74" cy="20" r="4" fill="#38bdf8"/><circle cx="198" cy="26" r="4" fill="#38bdf8"/><circle cx="142" cy="74" r="4" fill="#38bdf8"/><text x="174" y="64" fill="#86efac" font-size="10" font-family="monospace">CoM ∈ 支撑多边形</text></svg>`,
  },
  {
    id: 'fl-friction-cone',
    gameId: 'feilai-climb',
    title: '微刺仿生爪与库仑摩擦锥约束',
    category: '接触力学',
    realParam: '切向力 F_t ≤ μ·F_n ｜ 干岩 μ ≈ 0.85 vs 湿苔 μ ≈ 0.28',
    summary: '攀爬机器狗足端装配多组微米级高强度微刺爪，在粗糙石灰岩上可提供极高等效摩擦系数；但一旦踩上飞来峰渗水青苔，摩擦锥急剧收窄极易打滑脱壁。',
    inGameLink: '深灰干岩点最稳固，泛绿湿滑青苔点会持续消耗附着力且不能久留，风化碎石点只能承受短暂停留！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><polygon points="84,70 50,24 118,24" fill="rgba(52,211,153,0.18)" stroke="#34d399"/><polygon points="200,70 186,24 214,24" fill="rgba(251,113,133,0.2)" stroke="#fb7185"/><text x="48" y="84" fill="#86efac" font-size="9.5" font-family="monospace">干岩宽摩擦锥</text><text x="164" y="84" fill="#fda4af" font-size="9.5" font-family="monospace">湿苔窄摩擦锥</text></svg>`,
  },
  {
    id: 'fl-ik-workspace',
    gameId: 'feilai-climb',
    title: '关节逆运动学（IK）可达工作空间边界',
    category: '运动学规划',
    realParam: '最大伸展半径 L₁ + L₂ ｜ 避开奇异位形防扭矩激增',
    summary: '每条机械腿受大臂与小臂长度限制，存在环形可达工作空间。过度拉伸逼近奇异点会让关节所需扭矩飙升数倍，规划器必须交替迈步以带动躯干平稳上移。',
    inGameLink: '选中某条腿(1–4 或点击机械爪)后，高亮青色光环会标示当前可达的上方岩点，交替迈腿拉升机身登顶保俶巅！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><circle cx="120" cy="52" r="34" fill="rgba(56,217,255,0.10)" stroke="#38bdf8" stroke-dasharray="4 3"/><path d="M120 52 L138 30 L150 48" fill="none" stroke="#e2e8f0" stroke-width="3.5"/><circle cx="150" cy="48" r="4.5" fill="#fbbf24"/><text x="164" y="48" fill="#7dd3fc" font-size="10" font-family="monospace">IK 可达工作空间</text></svg>`,
  },

  // ---- 07 运河乒神 (yunhe-pingpong) ----
  {
    id: 'yh-stereo-track',
    gameId: 'yunhe-pingpong',
    title: '浙大级高速双目视觉 3D 弹道预测',
    category: '高速视觉',
    realParam: '帧率 240–500 FPS ｜ 落点预测误差 < 1.8 cm · 延迟 < 4 ms',
    summary: '乒乓球从对手球拍飞到本方桌面往往不足 0.35 秒。杭州高校研发的高速乒乓机器人通过双目相机在 15 毫秒内拟合重力、空气阻力与旋转加速度，提前锁死击球点。',
    inGameLink: '在拱墅运河“玉琮”国球馆 3D 球台上，开启力学透视(V)可见实时落点预测环与球速旋转矢量！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><polygon points="48,70 232,70 198,32 82,32" fill="#0c3252" stroke="#38bdf8" stroke-width="1.6"/><path d="M126 30 Q156 6 190 54" fill="none" stroke="#fbbf24" stroke-width="2.2" stroke-dasharray="4 2"/><circle cx="190" cy="54" r="7" fill="none" stroke="#2dd4bf" stroke-width="2"/><text x="20" y="22" fill="#7dd3fc" font-size="10" font-family="monospace">500Hz 双目追踪落点预测</text></svg>`,
  },
  {
    id: 'yh-magnus-spin',
    gameId: 'yunhe-pingpong',
    title: '高旋转弧圈球马格努斯弯曲与摩擦切击',
    category: '空气动力',
    realParam: '弧圈转速 80–130 r/s ｜ 侧旋弯道偏移可达 35 cm',
    summary: '横挥球拍瞬间摩擦球体侧面会产生强烈自旋，空气在球面两侧流速不同形成压差（马格努斯效应），使乒乓球在 3D 空中拐出极具欺骗性的大弧线！',
    inGameLink: '击球瞬间快速横向甩动鼠标（或按 A/D 挥拍）即可拉出凌厉的青/金色香蕉侧旋弧圈球晃晕对手！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><path d="M40 62 Q140 8 238 56" fill="none" stroke="#fb923c" stroke-width="2.6"/><circle cx="140" cy="30" r="8" fill="#fbbf24"/><path d="M128 22 A14 14 0 0 1 152 22" fill="none" stroke="#38bdf8" stroke-width="2"/><text x="86" y="78" fill="#fed7aa" font-size="10" font-family="monospace">ω 强侧旋 → 空中急拐弧圈</text></svg>`,
  },
  {
    id: 'yh-smash-impulse',
    gameId: 'yunhe-pingpong',
    title: '人形高速挥臂扭矩爆发与暴扣制胜',
    category: '全身爆发',
    realParam: '末端拍速 > 18 m/s ｜ 腰-肩-腕多关节链式动量传递',
    summary: '打出一记时速 140 km/h 的暴力扣杀需要人形机器人像专业国球手一样转髋、甩肩、抖腕逐级叠加角速度，在击球甜区瞬间释放全部动能。',
    inGameLink: '连续相持积满能量或抓住高球机会，击球瞬间按下左键/Space 轰出金色“玉琮烈焰暴扣”一锤定音！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><path d="M36 62 L182 28 L248 48" fill="none" stroke="#fde047" stroke-width="3"/><circle cx="182" cy="28" r="9" fill="#fb923c"/><text x="64" y="76" fill="#fde68a" font-size="10" font-family="monospace">腰肩腕链式加速 · 140 km/h 暴扣</text></svg>`,
  },

  // ---- 08 湘湖竞速 (xianghu-gait) ----
  {
    id: 'xh-cpg-phase',
    gameId: 'xianghu-gait',
    title: '中枢模式发生器（CPG）神经节律耦合',
    category: '仿生步态',
    realParam: '四腿振荡器相位差 Δφ ｜ 无须高层逐帧规划轨迹',
    summary: '受脊髓神经网络启发，CPG 用四个相互耦合的非线性振荡器直接生成平滑足端周期曲线。只需微调相位偏移，即可让四足在行走、对角小跑与高速飞奔间无缝切换。',
    inGameLink: '在湘湖越野赛中观察顶部实时四腿波形示波器，按 1/2/3/4 键或滑块实时调整步态相位与步频超越 AI 对手！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><path d="M22 45 Q42 16 62 45 T102 45 T142 45 T182 45 T222 45 T262 45" fill="none" stroke="#2dd4bf" stroke-width="2.2"/><path d="M22 45 Q42 74 62 45 T102 45 T142 45 T182 45 T222 45 T262 45" fill="none" stroke="#fbbf24" stroke-width="2" stroke-dasharray="4 3"/><text x="64" y="18" fill="#99f6e4" font-size="10" font-family="monospace">Trot 对角反相 Δφ = π</text></svg>`,
  },
  {
    id: 'xh-terrain-gait',
    gameId: 'xianghu-gait',
    title: '复杂地形自适应步态切换策略',
    category: '越野控制',
    realParam: '平路 Bound 5+ m/s ｜ 阶梯高抬腿 ｜ 浅滩涉水稳频',
    summary: '没有哪一种固定步态通吃全地形：平直柏油路用高步频飞奔(Bound)极速推进，遇湘湖青石阶必须切高抬腿(Climb)防绊脚，遇泥泞浅滩则需降频增稳防打滑。',
    inGameLink: '盯紧前方即将到来的地形色带（平路/石阶/涉水/碎石），提前半秒切换最佳步态与抬腿高度，避免绊摔丢速！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><rect x="20" y="54" width="60" height="18" fill="#1e293b" stroke="#2dd4bf"/><path d="M84 72 L104 72 L104 58 L124 58 L124 44 L144 44 L144 72" fill="#334155" stroke="#fbbf24"/><rect x="150" y="58" width="60" height="14" fill="#0c4a6e" stroke="#38bdf8"/><rect x="216" y="54" width="46" height="18" fill="#3f3f46" stroke="#a78bfa"/><text x="30" y="42" fill="#99f6e4" font-size="9">飞奔</text><text x="102" y="34" fill="#fde68a" font-size="9">高抬腿</text><text x="164" y="46" fill="#7dd3fc" font-size="9">稳频涉水</text></svg>`,
  },
  {
    id: 'xh-cot-efficiency',
    gameId: 'xianghu-gait',
    title: '运输能耗比（CoT）与速度-续航帕累托最优',
    category: '能效工程',
    realParam: 'CoT = P / (m·g·v) ｜ 优秀工业四足 CoT ≈ 0.35–0.65',
    summary: '运输成本(Cost of Transport)衡量每公斤体重移动一米消耗的能量。一味拉满步频会导致电功耗呈平方级飙升，聪明的越野策略是在平路高效提速、障区精准控耗。',
    inGameLink: '紧盯剩余电池电量！无脑满频狂飙可能在终点前断电，顺应地形动态调频才是兼顾冠军与高 CoT 3 星的秘诀！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><path d="M30 22 Q98 76 150 66 Q204 54 252 16" fill="none" stroke="#38bdf8" stroke-width="2.4"/><circle cx="136" cy="67" r="5.5" fill="#34d399"/><text x="98" y="36" fill="#86efac" font-size="10" font-family="monospace">最低 CoT 黄金配速点</text></svg>`,
  },
];
