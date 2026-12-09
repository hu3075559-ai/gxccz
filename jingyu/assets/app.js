/* 镜语 — 工作台逻辑 v2：多组项目管理 + 交付包导出 */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var state = { chars: [], groups: [], cur: 0, tab: 'prompt' };

  function blankGroup(shots) {
    return { shots: shots || [], continuity: { on: false, frame: '', action: '', light: '' } };
  }
  function newShot(o) {
    return Object.assign({
      dur: 5, lens: 65, mount: '手持', camPos: '', angle: '', framing: '', camMove: '',
      subjectPos: '', fg: '', bg: '', actions: '', who: '', en: '', zh: '', tone: '', sound: '', warns: ''
    }, o || {});
  }

  /* ---------------- 镜头预设 ---------------- */
  var PRESETS = [
    {
      id: 'emotion', name: '情绪戏 · 4镜 26s',
      shots: [
        { dur: 6, lens: 35, mount: '手持', angle: '平视', framing: '交代关系的全景', camMove: '只有极轻微自然晃动',
          actions: '（先交代谁在哪、各自在做什么，不要有台词。）' },
        { dur: 6, lens: 85, mount: '手持', framing: '头肩', camMove: '缓缓推进一小段',
          actions: '（一句话打破沉默。台词之后停一拍，不要立刻接动作。）' },
        { dur: 7, lens: 65, mount: '手持', framing: '侧面中景，带少量环境', camMove: '轻微摇镜保持构图',
          actions: '（情绪第一次漏出来：手、眼、呼吸，不靠台词。）' },
        { dur: 7, lens: 105, mount: '手持', framing: '局部特写（手/下颌/纸）', camMove: '极缓推进，幅度不超过画面十分之一',
          actions: '（收在动作上，不收回情绪。不给结论。）' }
      ]
    },
    {
      id: 'dialog', name: '对话戏 · 3镜 18s',
      shots: [
        { dur: 6, lens: 50, mount: '固定', angle: '平视', framing: '双人中景，隔桌相对', camMove: '不动',
          actions: '（交代两人位置与距离。台词一句。）' },
        { dur: 6, lens: 85, mount: '手持', framing: '头肩，对方肩部在边缘虚化', camMove: '只有极轻微自然晃动',
          actions: '（反打。接话，或者不接话。）' },
        { dur: 6, lens: 85, mount: '手持', framing: '反应镜头：听完之后的脸', camMove: '不动',
          actions: '（不给台词。只给一个动作的停顿。）' }
      ]
    },
    {
      id: 'action', name: '打戏 · 6镜 9s',
      shots: [
        { dur: 1.5, lens: 25, mount: '手持', angle: '贴地仰角', framing: '全身，前景带遮挡物', camMove: '跟随冲击方向小幅度甩',
          actions: '（第一击。动作起点必须有明确着力点。）' },
        { dur: 1.5, lens: 35, mount: '手持', angle: '侧向平视', framing: '腰部以上侧身', camMove: '横向跟移',
          actions: '（闪避。身体重心先动，武器后到。）' },
        { dur: 1.5, lens: 50, mount: '手持', angle: '略俯', framing: '中景，两人同框', camMove: '随冲撞轻微震动',
          actions: '（接触。只给一个明确的接触点。）' },
        { dur: 1.5, lens: 85, mount: '手持', angle: '平视', framing: '手部与武器特写', camMove: '不动',
          actions: '（细节：虎口、指节、刃口。）' },
        { dur: 1.5, lens: 24, mount: '手持', angle: '低角度', framing: '反打，对手冲进画面', camMove: '不退不让',
          actions: '（对手视角。压迫感靠焦段，不靠速度。）' },
        { dur: 1.5, lens: 105, mount: '固定', angle: '高角度俯拍', framing: '结果特写：倒在地上的局部', camMove: '不动',
          actions: '（结果。静止一拍，声音留白。）' }
      ]
    },
    {
      id: 'establish', name: '交代空间 · 2镜 9s',
      shots: [
        { dur: 5, lens: 24, mount: '滑轨', angle: '平视', framing: '建立镜头，交代完整空间与三个固定参照物', camMove: '极缓横移',
          actions: '（无人物。只让空间说话。）' },
        { dur: 4, lens: 35, mount: '手持', angle: '略俯', framing: '空间里的一处细节', camMove: '轻微推进',
          actions: '（一个细节，暗示这里发生过什么。）' }
      ]
    }
  ];

  /* ---------------- 示例项目（三组，可直接看交付包长什么样） ---------------- */
  var DEMO = {
    title: '第一集 · 修表铺',
    aspect: '2.39:1', fps: '60',
    era: '1997年，南方小城',
    look: '90年代南方小城的写实年代戏美术，颗粒细腻的胶片质感',
    grade: '8K，超写实，禁3D渲染、游戏引擎和CG质感。摄影：罗杰·狄金斯',
    banstyle: '现代手机、LED灯、塑料制品与当下流行服饰',
    scenedesc: '夜里十一点，卷帘门只拉到一半，雨声很密。柜台上一盏白炽台灯是店里唯一的光。',
    sceneprops: '玻璃柜台、墙上的挂钟、木凳、搪瓷杯、半落的卷帘门',
    light: '以柜台上一盏白炽台灯为唯一主光，冷调雨光从卷帘门缝斜切进来。禁额外电影补光、反光板与柔光箱。',
    c1: '暗茶木与灰绿墙皮', c2: '白衬衣与旧棉布', c3: '表盘金与台灯暖黄',
    soundkeep: '雨声、挂钟走针、卷帘门铁皮被风顶动的轻响、衣料摩擦',
    soundban: '背景音乐、氛围音乐、鼓点、持续嗡鸣与额外戏剧音效',
    mood: '父亲始终没有抬头。女儿三次想走，三次停住。情绪只往前走一步，不到和解。',
    pos: '父亲全组在柜台内侧，面向店门；女儿在柜台外侧，面向父亲。反打方向连续。',
    act: '从「装作没事」走到「不想再装」，不增加争执、拥抱与哭泣。',
    prop: '柜台上那只拆开的机械表，零件始终同一数量与位置；搪瓷杯只被端起一次。',
    chars: [
      { tag: 'A', desc: '女儿，24 岁，短发，深蓝牛仔外套与白衬衣，右肩挂一只旧帆布包', pos: '站在柜台外侧，面向父亲' },
      { tag: 'G', desc: '父亲，56 岁，灰白短发，深灰工装外套，左眼戴单目放大镜', pos: '坐在柜台内侧，面向店门' }
    ],
    groups: [
      {
        continuity: { on: false, frame: '', action: '', light: '' },
        shots: [
          { dur: 6, lens: 35, mount: '手持', camPos: '位于店门内侧', angle: '平视', framing: '柜台内外两人的中全景', subjectPos: 'A在画面左，G在画面右', camMove: '只有极轻微自然晃动',
            fg: '半落的卷帘门边缘与雨丝', bg: '玻璃柜台、墙上挂钟与台灯',
            actions: 'A站在柜台外，帆布包带被手指绕着收紧了一圈又松开。\nG低头拆表，螺丝刀停在表盖上一动不动。\nA开口，声音很轻，被雨声压住一半。',
            who: 'A', en: "I'm taking the ten o'clock bus.", zh: '我坐十点那班车。',
            tone: '平静，像在说明天要下雨；尾音没有上扬，不留商量的余地',
            sound: '雨声、挂钟走针、卷帘门轻响。不增加情绪强调音效。',
            warns: 'G全程不抬头，只有手上的螺丝刀停过一拍。\nA说完后不立刻转身，先看一眼柜台上的表。' },
          { dur: 5, lens: 85, mount: '手持', camPos: '位于柜台内侧', angle: '略俯', framing: 'G的头肩与双手', subjectPos: 'G在画面中部偏右，A的肩部虚化在左侧', camMove: '只有极轻微自然晃动',
            fg: 'A的少量肩部在左侧，高度虚化', bg: '台灯灯罩下缘与柜台玻璃',
            actions: 'G把螺丝刀插回木座，动作慢，像在拖时间。\n他用拇指抹去表盖边缘的一点灰。',
            who: 'G', en: 'Take the umbrella.', zh: '把伞带上。',
            tone: '不看人，声音低而干，像早就准备好的一句，藏在喉咙里很久了',
            sound: '螺丝刀落进木座的轻响、指腹擦过金属的细声、雨声。不增加情绪强调音效。',
            warns: 'G不抬头，视线始终在表上。\n台词说完后重新拆表，表示话题结束。' },
          { dur: 7, lens: 65, mount: '手持', camPos: '位于店门外侧偏左', angle: '平视', framing: 'A的侧面中景，带少量柜台与卷帘门', subjectPos: 'A在画面右三分，面朝左侧', camMove: '缓缓向左横移一小段，保持A在画右',
            fg: '卷帘门边缘虚化', bg: '雨夜街道与对面店铺的暗卷帘',
            actions: 'A伸手接过柜台上的伞，伞柄上还留着一圈胶布。\n她把伞夹在腋下，转身，走了两步。\n第三步没有落下。她停在雨里，背对镜头，肩膀抬了一下又落回去。',
            who: '', en: '', zh: '', tone: '',
            sound: '雨声在这一刻变大，脚步涉水的轻响，伞骨碰到肩的轻碰。不增加情绪强调音效。',
            warns: 'A只转身一次，不回头。\n停步发生在第三步，脚步必须有一拍明显的停顿。' },
          { dur: 8, lens: 105, mount: '手持', camPos: '位于柜台内侧，越过G的肩', angle: '平视', framing: 'G的脸部与握着表的手，鼻梁以上略压', subjectPos: 'G在画面左，面朝右前方（店门方向）', camMove: '极缓推进，推进幅度不超过画面的十分之一',
            fg: 'G的肩与工装衣领在下缘虚化', bg: '店门方向的一小片雨光，高度虚化',
            actions: 'G终于抬头，看向门外的方向。\n他的手指还捏着表，力度大到指节发白。\n他把表轻轻放回柜台，放得很正。\n嘴唇动了一下，没有出声。随后重新低下头，把放大镜推回左眼。',
            who: '', en: '', zh: '', tone: '',
            sound: '金属表壳落在玻璃上的清脆一声、雨声、挂钟走针。全组无对白。不增加情绪强调音效。',
            warns: 'G只抬头一次，视线不超过两秒，不落泪、不起身、不走出柜台。\n表必须完整落在玻璃面上再松手。\n结尾停在他低头戴回放大镜的一拍，不加任何镜头移动。' }
        ]
      },
      {
        continuity: { on: true, frame: 'G坐在柜台内侧，A在柜台外侧偏左，机位越过G的右肩', action: 'G把放大镜推回左眼，手停在表壳上', light: '柜台台灯为主光，雨光从卷帘门缝斜切进来' },
        shots: [
          { dur: 5, lens: 65, mount: '手持', camPos: '仍在柜台内侧，机位比上一组略向左移', angle: '平视', framing: 'G的上半身，A的手臂在右侧虚化', subjectPos: 'G在画面中，A在画右', camMove: '只有极轻微自然晃动',
            fg: 'A的手臂在右侧虚化', bg: '挂钟与奖状墙',
            actions: 'G的手停在表壳上，没有继续拆。\n他侧过头，看了一眼门口的方向。\n他把抽屉拉开一半，又推回去。',
            who: 'G', en: "You'll need the money for the ticket.", zh: '票钱你还没拿。',
            tone: '声音更干了，像在说一件与自己无关的事；说「票钱」时轻了一下',
            sound: '抽屉滑轨的摩擦、雨声、挂钟走针。不增加情绪强调音效。',
            warns: 'G的手始终在柜台内侧，不伸向画面外。\n抽屉只开一半，不开两次。' },
          { dur: 6, lens: 85, mount: '手持', camPos: '位于店门外侧，越过A的肩', angle: '平视', framing: 'A的头肩，G的手在左侧虚化', subjectPos: 'A在画面中偏右', camMove: '缓缓推进一小段',
            fg: 'G的手在左侧虚化', bg: '雨夜街道的反光',
            actions: 'A低头看着那只抽屉。\n她把伞换到左手，右手在帆布包里摸了一下，没摸到东西。\n她把手抽出来，什么也没拿。',
            who: 'A', en: 'I have enough.', zh: '够了。',
            tone: '很轻，说得快，像怕自己改口；句尾没有解释',
            sound: '帆布摩擦、雨声、伞骨轻碰。不增加情绪强调音效。',
            warns: 'A不走进店里，脚尖始终在门槛外。\n摸包的动作只有一次，不重复翻找。' },
          { dur: 7, lens: 50, mount: '固定', camPos: '位于店门正中，拉远到门外', angle: '平视', framing: '两人分隔在柜台两侧的对称中景', subjectPos: 'A在画面左，G在画面右，中间是柜台', camMove: '不动',
            fg: '门口的一小段雨帘虚化', bg: '店内深处与挂钟',
            actions: '两个人都不说话。\nG把抽屉推回去，声音很响。\nA转身，走进雨里，伞没有打开。',
            who: '', en: '', zh: '', tone: '',
            sound: '抽屉推回的响、雨声骤然变大、脚步远去。全组无对白时保留环境声。不增加情绪强调音效。',
            warns: '两人全程隔着柜台，不越过柜台，不出画再入画。\nA的伞始终没有打开，这是本组的关键细节。' }
        ]
      }
    ]
  };

  /* ---------------- 角色 ---------------- */
  function renderChars() {
    var box = $('#char-list');
    box.innerHTML = '';
    state.chars.forEach(function (c, i) {
      var d = document.createElement('div');
      d.className = 'shot';
      d.innerHTML =
        '<div class="shot-head"><b>角色 ' + (i + 1) + '</b><div class="acts"><button class="icon-btn" data-del-char="' + i + '">✕</button></div></div>' +
        '<div class="shot-body">' +
        '<div class="frow"><div><label class="fl">代号</label><input data-ck="tag" value="' + esc(c.tag) + '" placeholder="A"></div>' +
        '<div><label class="fl">位置（连续性）</label><input data-ck="pos" value="' + esc(c.pos) + '" placeholder="站在柜台外侧"></div></div>' +
        '<div><label class="fl">面容 / 发型 / 服装</label><textarea class="ta-xs" data-ck="desc" rows="2" placeholder="24岁，短发，深蓝牛仔外套">' + esc(c.desc) + '</textarea></div>' +
        '</div>';
      box.appendChild(d);
    });
    $$('[data-del-char]', box).forEach(function (b) {
      b.onclick = function () { state.chars.splice(+b.dataset.delChar, 1); renderChars(); render(); };
    });
    $$('[data-ck]', box).forEach(function (el) {
      el.oninput = function () {
        var idx = $$('.shot', box).indexOf(el.closest('.shot'));
        state.chars[idx][el.dataset.ck] = el.value;
        render();
      };
    });
  }

  /* ---------------- 组条 ---------------- */
  function renderGroups() {
    var bar = $('#group-bar');
    bar.innerHTML = '';
    state.groups.forEach(function (g, i) {
      var b = document.createElement('button');
      b.className = 'gchip' + (i === state.cur ? ' on' : '');
      var t = g.shots.reduce(function (a, s) { return a + (parseFloat(s.dur) || 0); }, 0);
      b.innerHTML = '<span>组 ' + (i + 1) + '</span><em>' + g.shots.length + '镜 · ' + (Math.round(t * 10) / 10) + 's</em>';
      b.onclick = function () { state.cur = i; renderGroups(); renderShots(); render(); };
      bar.appendChild(b);
    });
    var add = document.createElement('button');
    add.className = 'gchip add';
    add.textContent = '+ 新组';
    add.onclick = addGroup;
    bar.appendChild(add);

    if (state.groups.length > 1) {
      var dup = document.createElement('button');
      dup.className = 'gchip add';
      dup.textContent = '复制本组';
      dup.onclick = function () {
        var g = state.groups[state.cur];
        state.groups.splice(state.cur + 1, 0, JSON.parse(JSON.stringify(g)));
        state.cur += 1; renderGroups(); renderShots(); render();
      };
      bar.appendChild(dup);

      var del = document.createElement('button');
      del.className = 'gchip add';
      del.textContent = '删除本组';
      del.onclick = function () {
        if (!confirm('删除组 ' + (state.cur + 1) + '？')) return;
        state.groups.splice(state.cur, 1);
        state.cur = Math.max(0, state.cur - 1);
        renderGroups(); renderShots(); render();
      };
      bar.appendChild(del);
    }
  }

  function addGroup() {
    var g = blankGroup([newShot()]);
    var prev = state.groups[state.cur];
    if (prev && prev.shots.length) {
      var last = prev.shots[prev.shots.length - 1];
      var acts = String(last.actions || '').split(/\r?\n/).filter(Boolean);
      var frame = [last.subjectPos, last.camPos ? '机位' + last.camPos : '', last.bg ? '背景' + last.bg : '']
        .filter(Boolean).join('；');
      g.continuity = {
        on: true,
        frame: frame,
        action: acts.length ? acts[acts.length - 1] : '',
        light: ($('#p-light').value || '').split(/[。；]/)[0]
      };
    }
    state.groups.push(g);
    state.cur = state.groups.length - 1;
    renderGroups(); renderShots(); render();
    JYUI.toast('已新增组 ' + state.groups.length + '，续接字段按上一组尾帧自动填好了');
  }

  /* ---------------- 镜头 ---------------- */
  function renderShots() {
    var box = $('#shot-list');
    var g = state.groups[state.cur];
    box.innerHTML = '';
    if (!g) return;
    g.shots.forEach(function (s, i) {
      var d = document.createElement('div');
      d.className = 'shot';
      d.innerHTML =
        '<div class="shot-head"><b>镜头 ' + (i + 1) + '</b>' +
        '<div class="acts">' +
        '<button class="icon-btn" data-up="' + i + '" title="上移">↑</button>' +
        '<button class="icon-btn" data-down="' + i + '" title="下移">↓</button>' +
        '<button class="icon-btn" data-delshot="' + i + '" title="删除">✕</button>' +
        '</div></div>' +
        '<div class="shot-body">' +
        '<div class="frow-3">' +
        '<div><label class="fl">时长 s</label><input data-k="dur" value="' + esc(s.dur) + '"></div>' +
        '<div><label class="fl">焦段 mm</label><input data-k="lens" value="' + esc(s.lens) + '"></div>' +
        '<div><label class="fl">机身</label><input data-k="mount" value="' + esc(s.mount) + '" placeholder="手持"></div>' +
        '</div>' +
        '<div style="margin-bottom:10px"><label class="fl">摄影机位置</label><input data-k="camPos" value="' + esc(s.camPos) + '" placeholder="位于柜台内侧"></div>' +
        '<div class="frow">' +
        '<div><label class="fl">角度</label><input data-k="angle" value="' + esc(s.angle) + '" placeholder="略俯"></div>' +
        '<div><label class="fl">景别</label><input data-k="framing" value="' + esc(s.framing) + '" placeholder="上半身"></div>' +
        '</div>' +
        '<div class="frow">' +
        '<div><label class="fl">机位运动</label><input data-k="camMove" value="' + esc(s.camMove) + '" placeholder="缓缓推进一小段"></div>' +
        '<div><label class="fl">人物占位</label><input data-k="subjectPos" value="' + esc(s.subjectPos) + '" placeholder="A在画面左"></div>' +
        '</div>' +
        '<div class="frow">' +
        '<div><label class="fl">前景</label><textarea class="ta-xs" data-k="fg" rows="2" placeholder="A的手臂在左侧虚化">' + esc(s.fg) + '</textarea></div>' +
        '<div><label class="fl">背景</label><textarea class="ta-xs" data-k="bg" rows="2" placeholder="木柱与壁炉暖光">' + esc(s.bg) + '</textarea></div>' +
        '</div>' +
        '<div style="margin-bottom:10px"><label class="fl">动作（一拍一行）</label><textarea data-k="actions" rows="4" placeholder="她抬手停在半空。&#10;她垂眼，手落回身侧。">' + esc(s.actions) + '</textarea></div>' +
        '<div class="frow">' +
        '<div><label class="fl">谁</label><input data-k="who" value="' + esc(s.who) + '" placeholder="A"></div>' +
        '<div><label class="fl">语气</label><input data-k="tone" value="' + esc(s.tone) + '" placeholder="平静，尾音不扬"></div>' +
        '</div>' +
        '<div style="margin-bottom:10px"><label class="fl">英文台词</label><input data-k="en" value="' + esc(s.en) + '" placeholder="I am taking the ten o\'clock bus."></div>' +
        '<div style="margin-bottom:10px"><label class="fl">中文对照</label><input data-k="zh" value="' + esc(s.zh) + '" placeholder="我坐十点那班车。"></div>' +
        '<div style="margin-bottom:10px"><label class="fl">声音</label><textarea class="ta-xs" data-k="sound" rows="2" placeholder="保留雨声与衣料摩擦，不增加情绪强调音效">' + esc(s.sound) + '</textarea></div>' +
        '<div><label class="fl">⚠️ 禁项（一行一条，留空用默认两条）</label><textarea class="ta-xs" data-k="warns" rows="3" placeholder="G不抬头&#10;盘子放稳后才松手">' + esc(s.warns) + '</textarea></div>' +
        '</div>';
      box.appendChild(d);
    });

    $$('[data-k]', box).forEach(function (el) {
      el.oninput = function () {
        var idx = $$('.shot', box).indexOf(el.closest('.shot'));
        g.shots[idx][el.dataset.k] = el.value;
        render();
      };
    });
    $$('[data-delshot]', box).forEach(function (b) {
      b.onclick = function () { g.shots.splice(+b.dataset.delshot, 1); renderShots(); render(); };
    });
    $$('[data-up]', box).forEach(function (b) {
      b.onclick = function () {
        var i = +b.dataset.up; if (i === 0) return;
        var t = g.shots[i - 1]; g.shots[i - 1] = g.shots[i]; g.shots[i] = t;
        renderShots(); render();
      };
    });
    $$('[data-down]', box).forEach(function (b) {
      b.onclick = function () {
        var i = +b.dataset.down; if (i >= g.shots.length - 1) return;
        var t = g.shots[i + 1]; g.shots[i + 1] = g.shots[i]; g.shots[i] = t;
        renderShots(); render();
      };
    });
  }

  function esc(v) {
    return String(v === undefined || v === null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* ---------------- 收集 ---------------- */
  function flatShot(s) {
    return {
      dur: s.dur, lens: s.lens, mount: s.mount, camPos: s.camPos, angle: s.angle,
      framing: s.framing, camMove: s.camMove, subjectPos: s.subjectPos,
      fg: s.fg, bg: s.bg, actions: s.actions, sound: s.sound,
      warns: String(s.warns || '').split(/\r?\n/).filter(function (x) { return x.trim(); }),
      lines: (s.en || s.zh) ? [{ who: s.who, en: s.en, zh: s.zh, tone: s.tone }] : []
    };
  }

  function projectBase() {
    return {
      title: $('#p-title').value.trim(),
      aspect: $('#p-aspect').value,
      fps: $('#p-fps').value || 60,
      era: $('#p-era').value.trim(),
      look: $('#p-look').value.trim(),
      grade: $('#p-grade').value.trim(),
      banStyle: $('#p-banstyle').value.trim(),
      sceneDesc: $('#p-scenedesc').value.trim(),
      sceneProps: $('#p-sceneprops').value.trim(),
      light: $('#p-light').value.trim(),
      palette: { main: $('#p-c1').value.trim(), sub: $('#p-c2').value.trim(), acc: $('#p-c3').value.trim() },
      soundKeep: $('#p-soundkeep').value.trim(),
      soundBan: $('#p-soundban').value.trim(),
      mood: $('#p-mood').value.trim(),
      posContinuity: $('#p-pos').value.trim(),
      actContinuity: $('#p-act').value.trim(),
      propContinuity: $('#p-prop').value.trim(),
      bridge: $('#p-bridge') ? $('#p-bridge').checked : true,
      characters: state.chars.slice()
    };
  }

  function collect() {
    var p = projectBase();
    var g = state.groups[state.cur] || blankGroup();
    p.shots = g.shots.map(flatShot);
    p.continuity = g.continuity;
    return p;
  }

  /* ---------------- 输出 ---------------- */
  var TEXTS = { prompt: '', outline: '', ref: '', metaOutline: '', metaPrompt: '', pack: '', csv: '' };

  function render() {
    var p = collect();
    var total = JYEngine.totalDuration(p);
    $('#sum-pill').textContent = '组 ' + (state.cur + 1) + '/' + state.groups.length + ' · ' + p.shots.length + ' 镜 · ' + (Math.round(total * 10) / 10) + 's';

    TEXTS.outline = JYEngine.buildOutline(p);
    TEXTS.ref = JYEngine.buildRefPrompts(p);
    TEXTS.prompt = JYEngine.buildPrompt(p, { annotate: false });

    var cb = p.characters.filter(function (c) { return c.tag || c.desc; })
      .map(function (c) { return c.tag + '：' + c.desc; }).join('\n');

    TEXTS.metaOutline = JYEngine.fill(tplById('outline').body, {
      dialogue: '（把上一步产出的对白粘贴到这里）',
      scene: p.sceneDesc + (p.sceneProps ? '\n固定参照物：' + p.sceneProps : ''),
      characters: cb
    });
    TEXTS.metaPrompt = JYEngine.fill(tplById('shotprompt').body, {
      outline: TEXTS.outline, characters: cb, scene: p.sceneDesc, era: p.era, look: p.look
    });

    paint($('#out-prompt'), TEXTS.prompt);
    paint($('#out-outline'), TEXTS.outline);
    paint($('#out-ref'), TEXTS.ref);
    paint($('#out-meta'), TEXTS.metaOutline + '\n\n\n==============================\n\n\n' + TEXTS.metaPrompt);
    applyGate();
  }

  function paint(box, text) {
    box.innerHTML = '<pre>' + esc(text) + '</pre>';
  }

  /* ---------------- 交付包 ---------------- */
  function buildPack() {
    var base = projectBase();
    var out = [];
    var allShots = 0, allDur = 0;
    out.push('# ' + (base.title || '未命名项目') + ' · 镜语交付包');
    out.push('');
    out.push('> 生成时间：' + new Date().toLocaleString('zh-CN'));
    out.push('> 共 ' + state.groups.length + ' 组。每组约 30 秒。把每一组的「视频提示词」整段投给你用的视频模型即可。');
    out.push('');
    out.push('## 一、项目设定');
    out.push('');
    out.push('| 项 | 值 |');
    out.push('| --- | --- |');
    [['画幅', base.aspect], ['帧率', base.fps], ['年代/世界', base.era], ['美术风格', base.look],
     ['质感等级', base.grade], ['禁用风格', base.banStyle]].forEach(function (r) {
      if (r[1]) out.push('| ' + r[0] + ' | ' + r[1] + ' |');
    });
    out.push('');
    out.push('## 二、角色');
    out.push('');
    (base.characters || []).forEach(function (c) {
      out.push('- **' + (c.tag || '') + '**　' + (c.desc || '') + (c.pos ? '　（' + c.pos + '）' : ''));
    });
    out.push('');
    out.push('## 三、场景与光线');
    out.push('');
    if (base.sceneDesc) out.push('- 场景：' + base.sceneDesc);
    if (base.sceneProps) out.push('- 固定参照物：' + base.sceneProps);
    if (base.light) out.push('- 灯光：' + base.light);
    if (base.palette && base.palette.main) out.push('- 色彩 60:30:10：' + [base.palette.main, base.palette.sub, base.palette.acc].filter(Boolean).join(' / '));
    if (base.soundKeep) out.push('- 保留声音：' + base.soundKeep);
    if (base.soundBan) out.push('- 禁止声音：' + base.soundBan);
    out.push('');

    out.push('## 四、分镜总表');
    out.push('');
    out.push('| 组 | 镜 | 时长 | 焦段 | 机身 | 景别 | 动作摘要 |');
    out.push('| --- | --- | --- | --- | --- | --- | --- |');
    state.groups.forEach(function (g, gi) {
      g.shots.forEach(function (s, si) {
        var first = String(s.actions || '').split(/\r?\n/).filter(Boolean)[0] || '';
        allShots++; allDur += parseFloat(s.dur) || 0;
        out.push('| ' + (gi + 1) + ' | ' + (si + 1) + ' | ' + (s.dur || '') + 's | ' + (s.lens || '') + 'mm | ' +
          (s.mount || '') + ' | ' + (s.framing || '') + ' | ' + String(first).replace(/\|/g, '/') + ' |');
      });
    });
    out.push('');
    out.push('合计：' + allShots + ' 个镜头，约 ' + (Math.round(allDur * 10) / 10) + ' 秒。');
    out.push('');

    state.groups.forEach(function (g, gi) {
      var p = Object.assign({}, base, { shots: g.shots.map(flatShot), continuity: g.continuity });
      out.push('---');
      out.push('');
      out.push('## 组 ' + (gi + 1) + '　' + (Math.round(JYEngine.totalDuration(p) * 10) / 10) + ' 秒');
      out.push('');
      if (g.continuity && g.continuity.on) {
        out.push('### 续接块（接上一组尾帧）');
        out.push('');
        out.push('```text');
        out.push(JYEngine.buildContinuity(p));
        out.push('```');
        out.push('');
      }
      out.push('### 视频提示词');
      out.push('');
      out.push('```text');
      out.push(JYEngine.buildPrompt(p));
      out.push('```');
      out.push('');
      out.push('### 分镜大纲');
      out.push('');
      out.push('```text');
      out.push(JYEngine.buildOutline(p));
      out.push('```');
      out.push('');
      out.push('### 参考图提示词');
      out.push('');
      out.push('```text');
      out.push(JYEngine.buildRefPrompts(p));
      out.push('```');
      out.push('');
      out.push('### 抽卡记录');
      out.push('');
      out.push('| 镜 | 第几次 | 结果 | 改了什么 |');
      out.push('| --- | --- | --- | --- |');
      g.shots.forEach(function (s, si) {
        out.push('| ' + (si + 1) + ' |  | 过 / 重抽 |  |');
      });
      out.push('');
    });

    out.push('---');
    out.push('');
    out.push('## 五、拍前自检');
    out.push('');
    out.push('- [ ] 每个镜头都有焦段、机位点、角度、景别、人物占位五要素');
    out.push('- [ ] 每个镜头都有 2 条以上针对本镜的 ⚠️ 禁项');
    out.push('- [ ] 台词已转英文，口型能对上长度');
    out.push('- [ ] 反打镜头的肩部左右方向与上一镜一致');
    out.push('- [ ] 每组首镜与上一组尾帧机位差不超过 45°');
    out.push('- [ ] 角色、场景、位置图三类参考图已齐');
    return out.join('\n');
  }

  function buildCsv() {
    var rows = [['组', '镜号', '时长(s)', '焦段', '机身', '摄影机位置', '角度', '景别', '人物占位', '前景', '背景', '动作', '角色', '英文台词', '中文对照', '语气', '声音', '禁项']];
    state.groups.forEach(function (g, gi) {
      g.shots.forEach(function (s, si) {
        rows.push([gi + 1, si + 1, s.dur, s.lens, s.mount, s.camPos, s.angle, s.framing, s.subjectPos,
          s.fg, s.bg, String(s.actions || '').replace(/\r?\n/g, ' / '), s.who, s.en, s.zh, s.tone, s.sound,
          String(s.warns || '').replace(/\r?\n/g, ' / ')]);
      });
    });
    return rows.map(function (r) {
      return r.map(function (x) { return '"' + String(x === undefined || x === null ? '' : x).replace(/"/g, '""') + '"'; }).join(',');
    }).join('\n');
  }

  /* ---------------- 付费闸门 ---------------- */
  function isFree() {
    return !JYLicense.isPro() && JYLicense.trialLeft() <= 0;
  }

  function applyGate() {
    var locked = isFree();
    ['out-prompt', 'out-outline', 'out-ref', 'out-meta'].forEach(function (id) {
      var box = document.getElementById(id);
      if (!box) return;
      var pre = box.querySelector('pre');
      if (pre) pre.classList.toggle('locked', locked);
      var pw = box.querySelector('.paywall');
      if (locked && !pw) {
        var d = document.createElement('div');
        d.className = 'paywall';
        d.innerHTML = '<div class="paywall-box"><h4>免费额度已用完</h4>' +
          '<p>开通后解锁无限次输出、多组项目、交付包导出与全部 6 张元提示词。</p>' +
          '<button class="btn btn-primary btn-sm" data-activate>立即开通</button></div>';
        box.appendChild(d);
        box.style.minHeight = '340px';
      } else if (!locked && pw) {
        pw.remove();
        box.style.minHeight = '';
      }
    });
    $$('[data-copy],[data-dl],[data-pack]').forEach(function (b) { b.disabled = locked; b.style.opacity = locked ? .4 : 1; });

    var pill = $('#status-pill');
    var lic = JYLicense.readLicense();
    if (lic) {
      pill.textContent = lic.tierName + (lic.expireAt ? ' · 至 ' + lic.expireAt.slice(0, 10) : ' · 永久');
      pill.className = 'pill ok';
    } else {
      pill.textContent = '试用剩余 ' + JYLicense.trialLeft() + ' 次';
      pill.className = 'pill' + (JYLicense.trialLeft() <= 0 ? ' warn' : '');
    }
  }

  function consume() {
    if (JYLicense.isPro()) return true;
    if (JYLicense.trialLeft() <= 0) { JYUI.openPaywall(); return false; }
    JYLicense.useTrial();
    applyGate();
    return true;
  }

  /* ---------------- 提示词库 ---------------- */
  function tplById(id) {
    var r = null;
    JYLibrary.templates.forEach(function (t) { if (t.id === id) r = t; });
    return r;
  }

  function renderLibrary() {
    var box = $('#lib-list');
    box.innerHTML = '';
    var pro = JYLicense.isPro();
    JYLibrary.templates.forEach(function (t) {
      var open = pro || t.free;
      var d = document.createElement('div');
      d.className = 'outbox';
      d.style.marginBottom = '16px';
      d.id = 'lib-' + t.id;
      d.innerHTML =
        '<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;flex-wrap:wrap">' +
        '<span class="pill">' + t.tag + '</span><b style="font-family:var(--serif);font-size:15px">' + t.title + '</b>' +
        (open ? '' : '<span class="lock" style="position:static">会员</span>') +
        '<button class="btn btn-ghost btn-sm" style="margin-left:auto" data-copytpl="' + t.id + '">' + (open ? '复制全文' : '解锁') + '</button>' +
        '</div>' +
        '<p style="font-size:13px;color:var(--muted);margin-bottom:12px">' + t.desc + '</p>' +
        '<pre class="' + (open ? '' : 'locked') + '" style="max-height:' + (open ? 'none' : '160px') + '">' + esc(t.body) + '</pre>';
      box.appendChild(d);
    });
    $$('[data-copytpl]', box).forEach(function (b) {
      b.onclick = function () {
        var t = tplById(b.dataset.copytpl);
        if (!JYLicense.isPro() && !t.free) { JYUI.openPaywall(); return; }
        JYUI.copy(t.body, '已复制：' + t.title);
      };
    });
  }

  /* ---------------- 预设 ---------------- */
  function renderPresets() {
    var bar = $('#preset-bar');
    bar.innerHTML = '';
    PRESETS.forEach(function (p) {
      var b = document.createElement('button');
      b.className = 'btn btn-ghost btn-sm';
      b.textContent = p.name;
      b.onclick = function () {
        var g = state.groups[state.cur];
        if (g.shots.length && !confirm('用「' + p.name + '」替换当前组的 ' + g.shots.length + ' 个镜头？')) return;
        g.shots = p.shots.map(function (s) { return newShot(JSON.parse(JSON.stringify(s))); });
        renderShots(); renderGroups(); render();
        JYUI.toast('已套用预设：' + p.name);
      };
      bar.appendChild(b);
    });
  }

  /* ---------------- 事件 ---------------- */
  function bindTop() {
    $$('#p-title,#p-era,#p-look,#p-grade,#p-banstyle,#p-scenedesc,#p-sceneprops,#p-light,#p-c1,#p-c2,#p-c3,#p-soundkeep,#p-soundban,#p-mood,#p-pos,#p-act,#p-prop,#p-fps,#c-frame,#c-action,#c-light')
      .forEach(function (el) { el.oninput = render; });
    $('#p-aspect').onchange = render;
    $('#p-bridge').onchange = render;
    $('#c-on').onchange = function () {
      state.groups[state.cur].continuity.on = $('#c-on').checked;
      render();
    };
    renderPresets();

    $('#btn-addchar').onclick = function () {
      state.chars.push({ tag: String.fromCharCode(65 + state.chars.length), desc: '', pos: '' });
      renderChars(); render();
    };
    $('#btn-addshot').onclick = function () {
      state.groups[state.cur].shots.push(newShot());
      renderShots(); renderGroups(); render();
    };
    $('#btn-clear').onclick = function () {
      if (!confirm('清空当前项目？')) return;
      loadProject({
        title: '', aspect: '16:9', fps: '60', era: '', look: '', grade: '', banstyle: '',
        scenedesc: '', sceneprops: '', light: '', c1: '', c2: '', c3: '',
        soundkeep: '', soundban: '', mood: '', pos: '', act: '', prop: '',
        chars: [], groups: [blankGroup([newShot()])]
      });
    };
    $('#btn-demo').onclick = function () { loadProject(DEMO); JYUI.toast('已载入示例：修表铺（2 组 7 镜）'); };

    $$('.tab').forEach(function (t) {
      t.onclick = function () {
        $$('.tab').forEach(function (x) { x.classList.remove('on'); });
        t.classList.add('on');
        state.tab = t.dataset.tab;
        ['prompt', 'outline', 'ref', 'library', 'meta'].forEach(function (k) {
          $('#pane-' + k).style.display = k === state.tab ? '' : 'none';
        });
        if (state.tab === 'library') renderLibrary();
      };
    });

    var copyMap = { prompt: 'prompt', outline: 'outline', ref: 'ref', 'meta-outline': 'metaOutline', 'meta-prompt': 'metaPrompt' };
    $$('[data-copy]').forEach(function (b) {
      b.onclick = function () {
        if (!consume()) return;
        JYUI.copy(TEXTS[copyMap[b.dataset.copy]], '已复制');
      };
    });
    $$('[data-dl]').forEach(function (b) {
      b.onclick = function () {
        if (!consume()) return;
        var k = b.dataset.dl;
        var label = { prompt: '视频提示词', outline: '分镜大纲', ref: '参考图提示词' }[k] || '提示词';
        download(($('#p-title').value.trim() || '镜语') + '-组' + (state.cur + 1) + '-' + label + '.txt', TEXTS[k]);
        JYUI.toast('已下载');
      };
    });

    $$('[data-pack]').forEach(function (b) {
      b.onclick = function () {
        if (!consume()) return;
        var kind = b.dataset.pack;
        var base = ($('#p-title').value.trim() || '镜语项目');
        if (kind === 'md') { download(base + '-交付包.md', buildPack()); JYUI.toast('交付包已下载'); }
        else {
          download(base + '-分镜表.csv', '\uFEFF' + buildCsv());
          JYUI.toast('分镜表已下载，可直接导入表格或场记');
        }
      };
    });

    document.addEventListener('jy:license', function () {
      applyGate();
      if (state.tab === 'library') renderLibrary();
    });
  }

  function download(name, text) {
    var blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
  }

  function loadProject(d) {
    $('#p-title').value = d.title || '';
    $('#p-aspect').value = d.aspect || '16:9';
    $('#p-fps').value = d.fps || '60';
    if ($('#p-bridge')) $('#p-bridge').checked = d.bridge !== false;
    $('#p-era').value = d.era || '';
    $('#p-look').value = d.look || '';
    $('#p-grade').value = d.grade || '';
    $('#p-banstyle').value = d.banstyle || '';
    $('#p-scenedesc').value = d.scenedesc || '';
    $('#p-sceneprops').value = d.sceneprops || '';
    $('#p-light').value = d.light || '';
    $('#p-c1').value = d.c1 || '';
    $('#p-c2').value = d.c2 || '';
    $('#p-c3').value = d.c3 || '';
    $('#p-soundkeep').value = d.soundkeep || '';
    $('#p-soundban').value = d.soundban || '';
    $('#p-mood').value = d.mood || '';
    $('#p-pos').value = d.pos || '';
    $('#p-act').value = d.act || '';
    $('#p-prop').value = d.prop || '';
    state.chars = (d.chars || []).map(function (c) { return Object.assign({}, c); });
    state.groups = (d.groups || [blankGroup([newShot()])]).map(function (g) {
      return { shots: g.shots.map(function (s) { return newShot(Object.assign({}, s)); }), continuity: Object.assign({ on: false, frame: '', action: '', light: '' }, g.continuity || {}) };
    });
    state.cur = 0;
    renderChars(); renderGroups(); renderShots(); syncContinuityInputs(); render();
  }

  function syncContinuityInputs() {
    var c = (state.groups[state.cur] || { continuity: {} }).continuity || {};
    $('#c-on').checked = !!c.on;
    $('#c-frame').value = c.frame || '';
    $('#c-action').value = c.action || '';
    $('#c-light').value = c.light || '';
  }

  /* ---------------- 初始化 ---------------- */
  bindTop();
  loadProject(DEMO);
  if (location.hash && location.hash.indexOf('#lib-') === 0) {
    var tab = $('.tab[data-tab="library"]');
    if (tab) tab.click();
    var el = document.getElementById(location.hash.slice(1));
    if (el) setTimeout(function () { el.scrollIntoView({ block: 'center' }); }, 120);
  }
})();
