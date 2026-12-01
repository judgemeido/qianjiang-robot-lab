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

  // ---- 04 湖滨领航 (hubin-guidedog) ----
  {
    id: 'hb-admittance-leash',
    gameId: 'hubin-guidedog',
    title: '导盲硬质牵引杆“导纳柔顺力控”',
    category: '人机物理交互',
    realParam: '安全牵引力 4–12 N ｜ 冲击上限 < 18 N · 六维力传感器 500 Hz',
    summary: '浙江大学等研发的智能电子导盲犬采用带六维力传感器的硬质牵引杆连接视障用户：机器狗既要通过温和拉力传递转弯意图，又必须靠导纳方程滤除急拐猛刹带来的惊吓冲击。',
    inGameLink: '湖滨步行街避障时若急甩变道，牵引杆力会突破 18 N 泛红掉安心度；平滑划弧绕行可始终保持 4–12 N 翠绿舒适领航！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><rect x="34" y="34" width="46" height="22" rx="7" fill="#132b3a" stroke="#2dd4bf" stroke-width="2"/><line x1="80" y1="45" x2="176" y2="45" stroke="#fbbf24" stroke-width="3.5"/><circle cx="196" cy="45" r="14" fill="#1e3a5f" stroke="#38bdf8" stroke-width="2"/><text x="90" y="32" fill="#fde68a" font-size="10" font-family="monospace">F = 4–12 N 柔顺牵引</text><text x="86" y="70" fill="#99f6e4" font-size="10" font-family="monospace">M·a + B·v = F_leash</text></svg>`,
  },
  {
    id: 'hb-vln-semantics',
    gameId: 'hubin-guidedog',
    title: 'VLN 视觉语言街景语义导航（盲道/红绿灯/台阶）',
    category: '具身语义感知',
    realParam: '盲道居中误差 < 8 cm ｜ 红绿灯与台阶语义识别 > 98%',
    summary: '不同于普通避障机器人，城市电子导盲犬必须理解交通与无障碍语义：识别黄色盲道引导线、路口红绿灯倒计时、积水施工区与下行石阶，并通过语音与握柄震动提前告知主人。',
    inGameLink: '贴合金色盲道可稳态加分；红灯斑马线前务必按 Space 坐停护主，遇到石阶或积水前及时按 E 发出语音触觉提示！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><rect x="24" y="14" width="24" height="58" rx="6" fill="#0f172a" stroke="#64748b"/><circle cx="36" cy="28" r="6" fill="#fb7185"/><circle cx="36" cy="56" r="6" fill="#34d399" opacity="0.3"/><rect x="86" y="54" width="164" height="16" rx="3" fill="#eab308" opacity="0.35" stroke="#fbbf24"/><text x="86" y="36" fill="#99f6e4" font-size="10" font-family="monospace">红灯坐停(Space) · 台阶播报(E)</text><text x="122" y="66" fill="#fef08a" font-size="10" font-family="monospace">黄色盲道语义居中</text></svg>`,
  },
  {
    id: 'hb-social-force',
    gameId: 'hubin-guidedog',
    title: '社会力动态人流与杭州电瓶车轨迹预测',
    category: '人群运动规划',
    realParam: '前瞻预测时域 1.5 s ｜ 碰撞速度锥 VO + 应急撑地急刹',
    summary: '在人潮汹涌的湖滨商圈与龙翔桥路口，行人与外卖电瓶车随时变向。导盲犬采用社会力模型(SFM)与速度障碍锥实时推演未来 1.5 秒交汇点，提前平滑择隙穿行或撑地护主拦截。',
    inGameLink: '开启力学透视(V)可见每个行人与外卖电瓶车的未来 1.5 秒预测碰撞锥；突发加塞时果断按 Shift 触发四足护主急刹！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><polygon points="196,45 92,20 92,70" fill="rgba(251,113,133,0.18)" stroke="#fb7185" stroke-dasharray="4 3"/><circle cx="196" cy="45" r="10" fill="#fb7185"/><path d="M40 64 Q100 60 140 24" fill="none" stroke="#2dd4bf" stroke-width="2.4"/><circle cx="40" cy="64" r="7" fill="#2dd4bf"/><text x="118" y="16" fill="#fda4af" font-size="10" font-family="monospace">1.5s 电瓶车预测碰撞锥</text></svg>`,
  },

  // ---- 05 新安江智臂 (xinanjiang-manip) ----
  {
    id: 'xa-ik-elbow',
    gameId: 'xinanjiang-manip',
    title: '逆运动学多解与全身连杆避障（Elbow-Up / Down）',
    category: '机械臂运动学',
    realParam: '同一末端位姿存在双逆解 ｜ 连杆扫掠包络防 500 kV 碰弧',
    summary: '多关节机械臂到达同一个末端坐标时，通常存在“上肘(Elbow-Up)”与“下肘(Elbow-Down)”两组逆运动学解。高压带电舱作业时仅靠手抓位置避障远远不够，必须整体切换肘部构型才能绕开母排障碍。',
    inGameLink: '大臂或肘关节蹭到 500 kV 母排会立刻爆弧掉盾！按 F（或右键）瞬间翻转上/下肘构型，让整条碳纤维臂蛇形绕隙穿行！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><rect x="108" y="14" width="66" height="16" rx="3" fill="#450a0a" stroke="#fb7185"/><path d="M40 50 L118 20 L226 48" fill="none" stroke="#fb7185" stroke-width="2.2" stroke-dasharray="4 3"/><path d="M40 50 L124 76 L226 48" fill="none" stroke="#2dd4bf" stroke-width="3.5" stroke-linecap="round"/><circle cx="124" cy="76" r="5" fill="#fbbf24"/><text x="180" y="24" fill="#fda4af" font-size="9.5" font-family="monospace">上肘撞母排!</text><text x="150" y="82" fill="#99f6e4" font-size="9.5" font-family="monospace">按F切下肘绕行</text></svg>`,
  },
  {
    id: 'xa-peg-in-hole',
    gameId: 'xinanjiang-manip',
    title: '轴孔精密装配“楔紧卡死”与导纳柔顺力控（RCC）',
    category: '柔顺力控操作',
    realParam: '刚性容差 ±7.5° ｜ 导纳柔顺容差 ±16° · 六维力矩闭环',
    summary: '工业机器人插装轴孔零件(Peg-in-Hole)时，若纯靠刚性位置控制且姿态偏斜数度，零件会在孔口两点接触形成自锁“楔紧卡死(Jamming)”。开启导纳柔顺力控后，腕部模拟虚拟弹簧-阻尼，能借孔壁接触力矩自动纠偏滑入。',
    inGameLink: '用滚轮或 Q/E 旋转手腕对准倾斜插槽；若冒红光楔紧卡死，按 C 开启“导纳柔顺力控”，体验以柔克刚的丝滑顺应插装！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><rect x="174" y="24" width="64" height="42" rx="4" fill="#0f1f34" stroke="#38bdf8" stroke-width="2"/><rect x="122" y="34" width="54" height="22" rx="4" fill="#1e293b" stroke="#f472b6" stroke-width="2" transform="rotate(-12 149 45)"/><path d="M168 30 L152 24 M164 60 L150 66" stroke="#fb7185" stroke-width="2.2"/><text x="20" y="38" fill="#fda4af" font-size="9.5" font-family="monospace">偏角卡死(Jamming)</text><text x="20" y="60" fill="#99f6e4" font-size="9.5" font-family="monospace">按C柔顺自动纠偏!</text></svg>`,
  },
  {
    id: 'xa-teleop-ghost',
    gameId: 'xinanjiang-manip',
    title: '远程遥操作时延与预测幽灵臂显示（Teleop）',
    category: '特种遥操作',
    realParam: '屏蔽井链路时延 220 ms ｜ 预测幽灵显示抑制过冲振荡',
    summary: '在深井水电闸室或强电磁变电站中，远程遥操作机械臂常面临 200–400 ms 通信与执行时延。操作员凭视觉反馈强行拉杆极易引发“操作员诱发振荡(PIO)”，工程上通过叠加实时“预测幽灵臂(Predictive Display)”辅助“慢移-等待”稳健控制。',
    inGameLink: 'L3 真实接入 220 ms 指令延迟队列！紧盯青色虚线“预测幽灵臂”与滞后实体碳纤维臂的差值，切忌甩手过冲碰电！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><path d="M36 62 L116 26 L218 42" fill="none" stroke="#38bdf8" stroke-width="2.4" stroke-dasharray="5 3"/><path d="M36 62 L100 44 L178 58" fill="none" stroke="#cbd5e1" stroke-width="4" stroke-linecap="round"/><circle cx="218" cy="42" r="6" fill="none" stroke="#38bdf8" stroke-width="2"/><circle cx="178" cy="58" r="5" fill="#f472b6"/><text x="128" y="20" fill="#7dd3fc" font-size="9.5" font-family="monospace">青虚线: 0ms 预测幽灵</text><text x="122" y="80" fill="#f9a8d4" font-size="9.5" font-family="monospace">实体臂: +220ms 滞后追随</text></svg>`,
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
    id: 'yh-spin-pitch',
    gameId: 'yunhe-pingpong',
    title: '自旋接触力学与机械手腕“拍面倾角补偿”',
    category: '接触动力学',
    realParam: '上旋压拍 -20° ｜ 平击 0° ｜ 下旋亮拍提拉 +24°',
    summary: '高速乒乓球胶皮切向摩擦极强：水平拍面硬接强上旋球会向上借力飞出界，硬接强下旋削球则会向下咬合直坠下网！机器人腕关节必须依来球自旋 ω 精确前馈调节拍面俯仰角。',
    inGameLink: '看清来球旋转环：红(上旋)按 1 压拍防飞界、青(平球)按 2 快带、蓝(下旋)按 3 亮拍防下网！也可用滚轮顺滑调节！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><circle cx="66" cy="45" r="14" fill="#4c0519" stroke="#fb7185" stroke-width="2"/><line x1="94" y1="26" x2="108" y2="62" stroke="#2dd4bf" stroke-width="4" stroke-linecap="round"/><text x="26" y="76" fill="#fda4af" font-size="9.5" font-family="monospace">上旋→1压拍(-20°)</text><circle cx="192" cy="45" r="14" fill="#082f49" stroke="#38bdf8" stroke-width="2"/><line x1="234" y1="26" x2="218" y2="62" stroke="#fbbf24" stroke-width="4" stroke-linecap="round"/><text x="156" y="76" fill="#7dd3fc" font-size="9.5" font-family="monospace">下旋→3亮拍(+24°)</text></svg>`,
  },
  {
    id: 'yh-ekf-observability',
    gameId: 'yunhe-pingpong',
    title: 'EKF 扩展卡尔曼滤波破解“旋转不可见性”',
    category: '高速状态估计',
    realParam: '500 Hz 双目视觉 ｜ 朴素抛物线偏差 30cm vs EKF < 1.8cm',
    summary: '高速相机只能拍到球的质心坐标，直接套用重力抛物线公式会忽略马格努斯自旋力导致预测严重跑偏！扩展卡尔曼滤波(EKF)持续融合多帧加速度曲率反推不可见角速度 ω。',
    inGameLink: '对比桌面的灰色虚线环(无旋转预测)与青色实线环(EKF自旋估计)！可按 T 键实时开关 EKF 拍面自动补偿亲身对照效果！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><path d="M30 62 Q132 10 236 66" fill="none" stroke="#64748b" stroke-width="1.8" stroke-dasharray="5 4"/><path d="M30 62 Q126 18 202 52" fill="none" stroke="#2dd4bf" stroke-width="2.5"/><circle cx="202" cy="52" r="7" fill="none" stroke="#2dd4bf" stroke-width="2"/><text x="114" y="20" fill="#94a3b8" font-size="9.5" font-family="monospace">灰虚线: 无旋误判</text><text x="122" y="78" fill="#99f6e4" font-size="9.5" font-family="monospace">青实线: EKF 锁准旋转落点</text></svg>`,
  },
  {
    id: 'yh-singularity-tactic',
    gameId: 'yunhe-pingpong',
    title: '7-DOF 机械臂构型奇异点与“追身中路”战术',
    category: '机械臂运动学',
    realParam: '肘部正反手翻转耗时 +130 ms ｜ 追身中路为典型运动学死角',
    summary: '单主手 7 自由度人形乒乓机器人存在天然构型盲区：当高速球直逼其胸前中路时，机械臂被迫在正手/反手间强行翻转肘关节引发“奇异点减速”，极易回出冒高半机会球！',
    inGameLink: '开启力学透视(V)可见对方桌面金色【中路奇异区】与极边死角！用鼠标瞄准调动对手并偷袭中路，趁其冒高按 Space/左键暴扣绝杀！',
    diagramSvg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg"><polygon points="48,72 232,72 204,22 76,22" fill="#0c3252" stroke="#38bdf8"/><rect x="122" y="22" width="36" height="50" fill="rgba(251,191,36,0.28)" stroke="#fbbf24" stroke-dasharray="3 2"/><text x="92" y="15" fill="#fde68a" font-size="10" font-family="monospace">胸前中路: 正反手构型奇异区!</text></svg>`,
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
