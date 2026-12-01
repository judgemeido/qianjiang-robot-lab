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

  // ---- 03 龙井采青 (longjing-hands) ----
  {
    id: 'lj-visuotactile',
    gameId: 'longjing-hands',
    title: 'GelSight 视触觉传感器与微牛级指尖感知',
    category: '灵巧操作',
    realParam: '法向力分辨率 0.05 N ｜ 切向微滑移检测 120 Hz',
    summary: '灵巧手在硅胶指腹内嵌微型摄像头与三色 LED，通过捕捉硅胶表面微米级形变重建三维接触力场，让机器人像茶农指尖一样分辨茶叶嫩度与滑移趋势。',
    inGameLink: '长按鼠标/空格捏摘明前龙井“一芽一叶”时，观察指尖发光触觉力环：进入 0.55–1.25 N 翠绿甜区立刻上提采摘！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><ellipse cx="110" cy="45" rx="44" ry="22" fill="#102a2e" stroke="#34d399" stroke-width="2"/><circle cx="110" cy="45" r="9" fill="#34d399" opacity="0.75"/><path d="M160 45 L246 45" stroke="#fbbf24" stroke-dasharray="3 2"/><text x="164" y="34" fill="#86efac" font-size="10" font-family="monospace">0.55–1.25 N 甜区</text><text x="164" y="62" fill="#fda4af" font-size="10" font-family="monospace">&gt;1.4 N 捏碎失汁</text></svg>`,
  },
  {
    id: 'lj-impedance',
    gameId: 'longjing-hands',
    title: '阻抗与导纳柔顺力控防捏碎机制',
    category: '柔顺控制',
    realParam: 'F = K(x_d - x) + B(v_d - v) ｜ 虚拟柔顺刚度调节',
    summary: '刚性位置控制一旦多移动 1 毫米就会把脆嫩茶芽压成泥。阻抗控制让机械手指模拟柔软弹簧与阻尼器，即使茶枝随山风晃动也能稳定保持设定捏力。',
    inGameLink: '山风吹拂时茶枝会持续摆动，开启“柔顺阻尼档”能拓宽安全捏力窗口，降低误捏碎概率。',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><rect x="30" y="28" width="52" height="34" rx="6" fill="#1e293b" stroke="#38bdf8"/><path d="M82 45 L100 45 L108 32 L118 58 L128 32 L138 58 L146 45 L168 45" fill="none" stroke="#34d399" stroke-width="2.2"/><ellipse cx="198" cy="45" rx="22" ry="12" fill="#15803d" stroke="#86efac"/><text x="88" y="22" fill="#7dd3fc" font-size="10" font-family="monospace">虚拟弹簧阻尼 K, B</text></svg>`,
  },
  {
    id: 'lj-fine-vision',
    gameId: 'longjing-hands',
    title: '眼在手上（Eye-in-Hand）微距视觉分级',
    category: '具身视觉',
    realParam: '手腕 RGB-D 精度 ±0.4 mm ｜ 一芽一叶语义分割',
    summary: '仅靠远距离头部相机难以分辨密集茶蓬中的特级嫩芽与老化叶片。腕部微距视觉结合深度点云，实时标定每根芽柄的剪切点与品质等级。',
    inGameLink: '精准避开深绿老叶与露珠瓢虫，专采泛着嫩黄光泽的“明前特级芽”，连摘不断档可触发双倍茶艺评分！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><polygon points="62,22 146,16 146,74 62,68" fill="rgba(52,211,153,0.14)" stroke="#34d399"/><circle cx="118" cy="45" r="8" fill="#a3e635"/><rect x="26" y="34" width="36" height="22" rx="4" fill="#1e293b" stroke="#38bdf8"/><text x="158" y="42" fill="#bef264" font-size="10" font-family="monospace">特级一芽一叶</text><text x="158" y="60" fill="#7dd3fc" font-size="10" font-family="monospace">6D 采摘位姿锁定</text></svg>`,
  },

  // ---- 04 良渚拼玉 (liangzhu-puzzle) ----
  {
    id: 'lz-mrta-coop',
    gameId: 'liangzhu-puzzle',
    title: '异构多机协同任务规划（MRTA）',
    category: '多机协同',
    realParam: '人形灵巧作业 + 四足高机动越障 ｜ 异构能力互补',
    summary: '单一形态机器人很难通吃所有考古与应急场景：四足机器狗重心低、推力大、可穿行低矮坑道；人形机器人具备双手操作与高处放置能力，双机编队实现 1+1>2。',
    inGameLink: '按 Q 随时切换四足狗与人形机：派狗钻过低矮探方廊道压住石板机关，人形机趁机搬运良渚玉琮归位！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><rect x="24" y="20" width="90" height="50" rx="8" fill="#13253c" stroke="#38bdf8"/><rect x="166" y="20" width="90" height="50" rx="8" fill="#13253c" stroke="#fbbf24"/><path d="M114 38 L166 38 M166 52 L114 52" stroke="#2dd4bf" stroke-width="2"/><text x="38" y="49" fill="#bae6fd" font-size="10" font-family="monospace">人形：抓放玉琮</text><text x="176" y="49" fill="#fde68a" font-size="10" font-family="monospace">四足：钻廊推墩</text></svg>`,
  },
  {
    id: 'lz-affordance',
    gameId: 'liangzhu-puzzle',
    title: '具身环境可供性（Affordance）语义理解',
    category: '具身认知',
    realParam: '空间几何约束推理 ｜ 高度/质量/可抓取性三维标注',
    summary: '可供性理论指机器人不仅识别“这是石墩或玉琮”，更理解“对四足来说廊道可钻、石墩可推；对人形来说玉琮可握、转盘可旋”，由此自主拆解长程步骤。',
    inGameLink: '利用石墩压住承重机关释放四足，或借助可旋转文物转盘接力传递玉琮，在标准步数内通关夺取 3 星！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><rect x="30" y="20" width="60" height="24" rx="3" fill="#475569" stroke="#fbbf24"/><text x="36" y="36" fill="#fde68a" font-size="9">矮廊 h=0.6m</text><rect x="116" y="24" width="44" height="44" rx="6" fill="#0d3b36" stroke="#2dd4bf"/><circle cx="138" cy="46" r="12" fill="none" stroke="#a7f3d0" stroke-width="2"/><text x="174" y="42" fill="#99f6e4" font-size="10" font-family="monospace">玉琮：仅人形可搬</text><text x="174" y="60" fill="#fde68a" font-size="10" font-family="monospace">夯土墩：四足推动</text></svg>`,
  },
  {
    id: 'lz-vla-grounding',
    gameId: 'liangzhu-puzzle',
    title: '视觉-语言-动作（VLA）长程任务链规划',
    category: '具身大模型',
    realParam: '端到端多模态策略 ｜ 分层任务树 Sub-goal 拆解',
    summary: '面对五千年良渚考古仓这类复杂多步骤空间修复任务，VLA 大模型将高层语义目标拆解为子任务序列（移障→解锁→转运→归位），并在执行失败时动态回溯重规划。',
    inGameLink: '善用底部“撤销一步(Z)”测试不同解谜路线，找出最少协同移动步数的最优子任务序列！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><circle cx="48" cy="45" r="14" fill="#1e3a5f" stroke="#38bdf8"/><circle cx="114" cy="45" r="14" fill="#1e3a5f" stroke="#fbbf24"/><circle cx="180" cy="45" r="14" fill="#1e3a5f" stroke="#2dd4bf"/><circle cx="240" cy="45" r="14" fill="#14532d" stroke="#34d399"/><path d="M62 45 L100 45 M128 45 L166 45 M194 45 L226 45" stroke="#94a3b8" stroke-width="2"/><text x="41" y="49" fill="#fff" font-size="9">探</text><text x="107" y="49" fill="#fff" font-size="9">压</text><text x="173" y="49" fill="#fff" font-size="9">运</text><text x="233" y="49" fill="#fff" font-size="9">合</text></svg>`,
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

  // ---- 07 滨江智造 (binjiang-factory) ----
  {
    id: 'bj-dualarm-plan',
    gameId: 'binjiang-factory',
    title: '双臂无碰撞协同运动规划（Dual-Arm）',
    category: '智能制造',
    realParam: '节拍 Takt Time < 4.5 s/件 ｜ 实时避障关节空间规划',
    summary: '在杭州滨江“中国视谷”具身智造产线上，双臂轮式人形机器人左右手可并行处理不同工位：左手分拣核心模组，右手自动装配锁附，大幅压缩整机装配节拍。',
    inGameLink: '上下双线传送带同时来料！精准点击对应零部件或按快捷键 A/S/D/F 装配至工装台，千万别把红色残次品装进整机！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><rect x="122" y="34" width="36" height="40" rx="6" fill="#1e3a5f" stroke="#38bdf8"/><path d="M122 44 L76 28 L46 42" fill="none" stroke="#2dd4bf" stroke-width="4" stroke-linecap="round"/><path d="M158 44 L204 28 L234 42" fill="none" stroke="#fbbf24" stroke-width="4" stroke-linecap="round"/><text x="32" y="72" fill="#99f6e4" font-size="10" font-family="monospace">左臂抓取定子</text><text x="174" y="72" fill="#fde68a" font-size="10" font-family="monospace">右臂锁附雷达</text></svg>`,
  },
  {
    id: 'bj-6d-pose',
    gameId: 'binjiang-factory',
    title: '高速移动件 6D 视觉位姿估计与动态追踪',
    category: '工业视觉',
    realParam: '动态抓取精度 ±0.2 mm ｜ 传送带速度 0.4–1.2 m/s',
    summary: '面对流动传送带上姿态各异的谐波减速器与定子线圈，深度视觉系统以 60 FPS 估算零件三维位置与旋转角，并结合传送带编码器提前预测拦截抓取点。',
    inGameLink: '当零件滑入高亮“视觉抓取框”内抓取可获满额精准加分；发现冒火花或裂纹的次品件务必立刻按 X/右键剔除！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><rect x="20" y="54" width="240" height="16" rx="4" fill="#1e293b" stroke="#475569"/><rect x="108" y="24" width="58" height="32" rx="4" fill="rgba(45,212,191,0.16)" stroke="#2dd4bf" stroke-dasharray="4 2"/><rect x="124" y="32" width="26" height="18" rx="3" fill="#38bdf8"/><text x="174" y="38" fill="#99f6e4" font-size="10" font-family="monospace">6D位姿实时锁框</text></svg>`,
  },
  {
    id: 'bj-torque-bolt',
    gameId: 'binjiang-factory',
    title: '伺服拧紧力矩闭环与柔性防滑牙',
    category: '协作装配',
    realParam: '额定拧紧力矩 18 ± 0.5 N·m ｜ 电流-扭矩实时校验',
    summary: '机器人关节模组封装对螺栓预紧力极其敏感。末端伺服批头通过监测扭矩-转角斜率曲线，一旦贴合落座即精确关断，防止滑牙或虚接。',
    inGameLink: '集齐整机所需的“定子+减速器+雷达”三件套后，迅速点击“伺服锁附(Space)”完成下线质检，冲刺加急订单连击！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><path d="M28 72 L118 68 Q166 64 198 22 L248 22" fill="none" stroke="#fbbf24" stroke-width="2.4"/><line x1="198" y1="16" x2="198" y2="76" stroke="#34d399" stroke-dasharray="3 2"/><text x="58" y="34" fill="#fde68a" font-size="10" font-family="monospace">落座→18 N·m 精确关断</text></svg>`,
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
