/* 镜语 · 小白模式 —— 一个输入框 → 确认主角与场景 → 30 秒一段 → 完整步骤
 * 流程：讲故事 → 自动提取主角/场景（可改）→ 按段生成六段式提示词 → 逐段可调 → 导出完整交付
 */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------------- 状态 ---------------- */
  var state = {
    story: '',
    base: null,        // 标题/画幅/风格/主角/场景等
    segs: [],          // [{beats:[...]}]
    ok: false
  };

  /* ---------------- 风格预设 ---------------- */
  var STYLES = {
    period:   { label: '年代写实',   palette: ['暗木与灰调', '旧棉布与米白', '灯光暖黄'], look: '写实年代戏美术，胶片颗粒质感' },
    urban:    { label: '现代都市',   palette: ['冷灰蓝与水泥色', '米白与浅牛仔', '霓虹或车灯点缀'], look: '现代都市写实，画面干净克制' },
    suspense: { label: '冷调悬疑',   palette: ['深蓝黑', '灰白', '冷白光源'], look: '悬疑写实，低照度，阴影面积大' },
    warm:     { label: '温暖治愈',   palette: ['奶油米色与原木色', '浅灰', '橙黄暖光'], look: '治愈系写实，柔光，氛围温和' }
  };

  var CAMS = [
    { lens: 35,  angle: '平视', framing: '交代空间与人物位置的全景', camPos: '位于空间一侧', camMove: '只有极轻微自然晃动' },
    { lens: 50,  angle: '平视', framing: '人物中景', camPos: '位于人物侧前方', camMove: '轻微推进一小段' },
    { lens: 85,  angle: '平视', framing: '头肩近景', camPos: '位于人物正前方偏侧', camMove: '不动' },
    { lens: 65,  angle: '平视', framing: '侧面中近景（与上一镜反打对轴）', camPos: '位于人物另一侧', camMove: '只有极轻微自然晃动' },
    { lens: 105, angle: '平视', framing: '局部特写（手/眼/关键物件）', camPos: '贴近人物或物件', camMove: '极缓推进，幅度不超过画面十分之一' }
  ];

  /* ---------------- 故事解析 ---------------- */
  function splitSentences(text) {
    return String(text || '')
      .replace(/\r/g, '')
      .split(/[。！？!?…\n]+/)
      .map(function (s) { return s.trim(); })
      .filter(function (s) { return s.length > 1; });
  }

  var ROLE_WORDS = ['少年', '少女', '男孩', '女孩', '男人', '女人', '老人', '老太太', '父亲', '母亲', '爸爸', '妈妈',
    '女儿', '儿子', '爷爷', '奶奶', '外婆', '外公', '老板', '店员', '医生', '护士', '警察', '司机',
    '学生', '老师', '快递员', '外卖员', '上班族', '程序员', '姑娘', '小伙', '年轻人', '客人', '新娘', '新郎'];
  var NAME_BLOCK = /^(一个|一位|这时|然后|突然|接着|于是|终于|慢慢|轻轻|转身|抬头|低头|只见|听到|看见|房间|教室|门口|窗外|雨中|街头)$/;
  var NAME_PARTICLE = /[她他我你它们只都就也又才还很太更没不被把让给的地得着了过轻慢突先摆手停吸肩起直立回转进出开合到是有了和与跟对向从上下里外中边点切拼并齐]/;
  var LOCS = ['老屋', '老房子', '出租屋', '卧室', '客厅', '书房', '厨房', '阳台', '天台', '房间', '家里', '家中',
    '教室', '办公室', '会议室', '医院', '病房', '诊所', '便利店', '超市', '菜市场', '早餐店', '小卖部',
    '火车站', '地铁站', '公交站', '车站', '咖啡馆', '咖啡店', '餐厅', '食堂', '面馆', '酒馆', '旅馆', '酒店',
    '宿舍', '楼道', '楼顶', '屋顶', '桥下', '公园', '操场', '图书馆', '车库', '院子', '巷子', '胡同', '街头', '街上', '路口', '理发店', '修表铺'];
  var TIME_RE = /(深夜|凌晨|清晨|早上|上午|中午|午后|黄昏|傍晚|夜里|夜晚|雨夜|大雨天|雨天)/;
  var ERA_RE = /(\d{4}\s*年|九十年代|9\d年代|八九十年代|民国|古代|清朝|明朝|唐朝|宋朝|抗战|上世纪)/;

  function stripQuotes(text) {
    return String(text || '').replace(/[「“"][^」”"]*[」”"]/g, '，');
  }

  function extractChars(story) {
    var bare = stripQuotes(story);
    var found = [];
    var seen = {};
    var re = /([一-龥]{2,4})(?=说|问|喊|答|道|想|看|笑|哭|走|站|坐|跑|伸手|回头|转身|开口|低头|抬头)/g;
    var m;
    while ((m = re.exec(bare))) {
      var name = m[1];
      if (!NAME_BLOCK.test(name) && !NAME_PARTICLE.test(name) && !/的$/.test(name) && !seen[name]) { seen[name] = 1; found.push(name); }
    }
    var r2;
    var reName = /((?:老|小|阿)[一-龥])(?=[，。！？\n]|的|说|看|笑|照|摆|问|喊|站|坐|走|还是)/g;
    while ((r2 = reName.exec(bare))) {
      if (!NAME_PARTICLE.test(r2[1]) && !seen[r2[1]]) { seen[r2[1]] = 1; found.push(r2[1]); }
    }
    var roles = [];
    ROLE_WORDS.forEach(function (w) { if (bare.indexOf(w) >= 0 && roles.indexOf(w) < 0) roles.push(w); });

    var chars = [];
    if (found.length) {
      found.slice(0, 2).forEach(function (n) {
        chars.push({ tag: String.fromCharCode(65 + chars.length), desc: n + '（年龄 / 外貌 / 服装请确认或补充）', pos: '在场景中，面向画面右侧（可按需要调整）' });
      });
    } else if (roles.length) {
      roles.slice(0, 2).forEach(function (r) {
        chars.push({ tag: String.fromCharCode(65 + chars.length), desc: '故事中的' + r + '（请补充年龄 / 外貌 / 服装，默认：穿与故事氛围相符的日常服装，面容普通而真实）', pos: '在场景中，面向画面右侧（可按需要调整）' });
      });
    } else {
      chars.push({ tag: 'A', desc: '故事主角，30 岁上下，穿与故事氛围相符的日常服装，面容普通而真实（建议补充性别 / 年龄 / 服装）', pos: '在场景中，面向画面右侧（可按需要调整）' });
    }
    if (chars.length === 1 && /[她]/.test(bare) && /[他]/.test(bare)) {
      chars.push({ tag: 'B', desc: '另一位主角（与 A 相对的人物，请补充外貌与服装）', pos: '在场景中，面向画面左侧（可按需要调整）' });
    }
    return chars;
  }

  function extractScene(story) {
    var bare = stripQuotes(story);
    var time = '';
    var tm = bare.match(TIME_RE);
    if (tm) time = tm[1];
    var loc = '';
    /* 先按地点词库找（取词所在小句，去掉主语和动词） */
    var bestIdx = -1, bestNoun = '';
    LOCS.forEach(function (w) {
      var i = bare.indexOf(w);
      if (i >= 0 && (bestIdx < 0 || i < bestIdx)) { bestIdx = i; bestNoun = w; }
    });
    if (bestIdx >= 0) {
      var from = Math.max(0, bestIdx - 18);
      var chunk = bare.slice(from, bestIdx + bestNoun.length);
      var parts = chunk.split(/[，。！？!?\n]/);
      var tail = parts[parts.length - 1] || bestNoun;
      var vm = tail.match(/(?:回到|来到|走进|走回|回到|住在|站在|躲进|逃到|在)/);
      if (vm && vm.index > 0) tail = tail.slice(vm.index + vm[0].length);
      if (tail.length >= 2) loc = tail;
    }
    if (!loc) {
      var lm = bare.match(/(?:在|来到|走进|回到|住在|站在)([一-龥]{2,14}?)(?=里|中|内|门口|前|边|上|，|$)/);
      if (lm) loc = lm[1];
    }
    var desc = (time ? time + '，' : '') + (loc || '一个安静的室内空间（建议改成具体地点）');
    var night = /夜|凌晨|雨|黄昏|傍晚/.test(desc);
    var light = night
      ? '以一盏暖色台灯或街灯为主光，环境低照度，窗外有微弱冷光。禁额外补光。'
      : '以自然窗光为主光，光源方向固定。禁额外补光。';
    return {
      desc: desc,
      props: '与场景相符的 2-3 件固定物件，例如桌椅、灯、门窗（建议改成具体物品）',
      light: light,
      era: (bare.match(ERA_RE) || [''])[0] || '现代'
    };
  }

  function extractQuotes(text) {
    var out = [];
    var re = /[「“"]([^」”"]{2,60})[」”"]/g, m;
    while ((m = re.exec(text))) out.push(m[1]);
    return out;
  }

  /* ---------------- 分段规划 ---------------- */
  function planSegments(story) {
    var beats = splitSentences(story);
    if (beats.length === 1) {
      var cls = beats[0].split(/[，,；;]+/).map(function (x) { return x.trim(); }).filter(Boolean);
      beats = [];
      for (var i = 0; i < cls.length; i += 2) beats.push(cls.slice(i, i + 2).join('，'));
    }
    if (!beats.length) beats = [story.trim()];
    var segCount = Math.max(1, Math.ceil(beats.length / 5));
    var per = Math.ceil(beats.length / segCount);
    var segs = [];
    for (var s = 0; s < segCount; s++) {
      var b = beats.slice(s * per, (s + 1) * per);
      if (b.length) segs.push({ beats: b });
    }
    return segs;
  }

  function beatToShot(beat, idx, chars) {
    var cam = CAMS[idx % CAMS.length];
    var clauses = beat.split(/[，,；;]+/).map(function (x) { return x.trim(); }).filter(Boolean);
    if (clauses.length > 1) clauses = clauses.filter(function (c) { return c.length > 2; });
    clauses = clauses.slice(0, 3);
    if (!clauses.length) clauses = [beat];
    var actions = clauses.map(function (c) { return /。$|[””」]$/.test(c) ? c : c + '。'; });
    var quotes = extractQuotes(beat);
    var line = null;
    if (quotes.length) {
      line = { who: (chars[0] || {}).tag || 'A', en: '', zh: quotes[0], tone: '平静，按台词的自然节奏，不喊不哭腔' };
    }
    return {
      dur: clauses.length > 2 ? 8 : (quotes.length ? 7 : 6),
      lens: cam.lens, mount: '手持', camPos: cam.camPos, angle: cam.angle,
      framing: cam.framing, camMove: cam.camMove,
      subjectPos: (chars[0] || {}).tag ? (chars[0].tag + ' 在画面中') : '',
      fg: idx > 0 ? '上一镜人物的肩部或手部在画面边缘，高度虚化' : '门框、窗沿等场景边缘在画面一侧，高度虚化',
      bg: '场景深处与主光源，保持空间关系一致',
      actions: actions.join('\n'),
      who: line ? line.who : '', en: '', zh: line ? line.zh : '', tone: line ? line.tone : '',
      sound: '保留环境自然声：脚步、衣料、物件轻响。不增加情绪强调音效与背景音乐。',
      warns: ''
    };
  }

  function buildSegShots(seg, chars) {
    return (seg.beats || []).map(function (b, i) { return beatToShot(b, i, chars); });
  }

  function segBase(base, seg, prevSeg) {
    var p = {
      title: base.title, aspect: base.aspect, fps: 60,
      era: base.era, look: base.look, grade: base.grade, banStyle: base.banStyle,
      sceneDesc: base.sceneDesc, sceneProps: base.sceneProps, light: base.light,
      palette: base.palette, soundKeep: base.soundKeep, soundBan: base.soundBan,
      mood: base.mood, posContinuity: base.posContinuity, actContinuity: base.actContinuity,
      propContinuity: base.propContinuity, characters: base.characters, lang: 'zh'
    };
    p.shots = buildSegShots(seg, base.characters);
    if (prevSeg) {
      var prevShots = buildSegShots(prevSeg, base.characters);
      var last = prevShots[prevShots.length - 1];
      var acts = String(last.actions || '').split(/\r?\n/).filter(Boolean);
      p.continuity = {
        on: true,
        frame: [last.subjectPos, last.camPos ? '机位' + last.camPos : '', last.bg ? '背景' + last.bg : ''].filter(Boolean).join('；'),
        action: acts.length ? acts[acts.length - 1] : '',
        light: String(base.light || '').split(/[。；]/)[0]
      };
    } else {
      p.continuity = { on: false, frame: '', action: '', light: '' };
    }
    return p;
  }

  /* ---------------- 生成入口 ---------------- */
  function reparse() {
    var story = $('#story').value.trim();
    if (story.length < 10) { JYUI.toast('再多写一点——一个完整的小故事至少一两句话'); return false; }
    state.story = story;
    var scene = extractScene(story);
    var chars = extractChars(story);
    var styleKey = $('#c-style') ? $('#c-style').value : 'period';
    var st = STYLES[styleKey];
    var prev = state.base || {};
    state.base = {
      title: (prev && prev.title) || '我的短片',
      aspect: (prev && prev.aspect) || '16:9',
      era: scene.era,
      look: st.look,
      grade: '8K，超写实，禁3D渲染、游戏引擎和CG质感。',
      banStyle: '动漫风、3D渲染感与画面内任何文字水印',
      sceneDesc: prev.sceneDescOverride || scene.desc,
      sceneProps: prev.scenePropsOverride || scene.props,
      light: prev.lightOverride || scene.light,
      palette: { main: st.palette[0], sub: st.palette[1], acc: st.palette[2] },
      soundKeep: '环境自然声',
      soundBan: '背景音乐、鼓点与情绪强调音效',
      mood: '表演克制，情绪只往前走一步，不把情绪写在脸上。',
      posContinuity: chars.map(function (c) { return c.tag + '全组' + c.pos; }).join('；'),
      actContinuity: '从故事开头走到结尾，不增加故事里没有的争执、拥抱与哭泣。',
      propContinuity: '故事中出现的物件位置与状态（含捆扎、开关、盛装、在谁手里）在各镜之间保持连续，状态变化必须有对应动作镜交代，不许凭空跳变。',
      characters: chars,
      sceneDescOverride: prev.sceneDescOverride || null,
      scenePropsOverride: prev.scenePropsOverride || null,
      lightOverride: prev.lightOverride || null
    };
    if (!prev._planned) {
      state.segs = planSegments(story);
    }
    state.ok = true;
    return true;
  }

  function show(el, on) { el.style.display = on ? '' : 'none'; }

  function startFromStory() {
    var story = $('#story').value.trim();
    if (story.length < 10) { JYUI.toast('先讲一个完整的小故事（一两句话也可以）'); return; }
    state.base = null; prevPlannedReset();
    reparse();
    fillStep2();
    show($('#step2'), true);
    show($('#step3'), false);
    show($('#step4'), false);
    $('#step2').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function prevPlannedReset() { /* 重新讲故事时按故事重新分段 */ }

  function fillStep2() {
    var b = state.base;
    $('#c-title').value = b.title;
    $('#c-aspect').value = b.aspect;
    $('#c-a-desc').value = b.characters[0] ? b.characters[0].desc : '';
    $('#c-a-pos').value = b.characters[0] ? b.characters[0].pos : '';
    $('#c-b-desc').value = b.characters[1] ? b.characters[1].desc : '';
    $('#c-b-pos').value = b.characters[1] ? b.characters[1].pos : '';
    $('#c-scene').value = b.sceneDesc;
    $('#c-props').value = b.sceneProps;
    $('#c-light').value = b.light;
  }

  function readStep2() {
    var b = state.base;
    b.title = $('#c-title').value.trim() || '我的短片';
    b.aspect = $('#c-aspect').value;
    b.sceneDesc = $('#c-scene').value.trim();
    b.sceneProps = $('#c-props').value.trim();
    b.light = $('#c-light').value.trim();
    b.characters = [];
    var ad = $('#c-a-desc').value.trim(), ap = $('#c-a-pos').value.trim();
    if (ad) b.characters.push({ tag: 'A', desc: ad, pos: ap || '在场景中' });
    var bd = $('#c-b-desc').value.trim(), bp = $('#c-b-pos').value.trim();
    if (bd) b.characters.push({ tag: 'B', desc: bd, pos: bp || '在场景中' });
    if (!b.characters.length) b.characters.push({ tag: 'A', desc: '故事主角（请补充外貌与服装）', pos: '在场景中' });
    b.posContinuity = b.characters.map(function (c) { return c.tag + '全组' + c.pos; }).join('；');
  }

  function generate() {
    readStep2();
    var st = STYLES[$('#c-style').value] || STYLES.period;
    state.base.palette = { main: st.palette[0], sub: st.palette[1], acc: st.palette[2] };
    state.base.look = st.look;
    state.base.soundKeep = '环境自然声';
    state.base.soundBan = '背景音乐、鼓点与情绪强调音效';
    if (!$('#seg-list').children.length) state.segs = planSegments(state.story);
    state.ok = true;
    renderSegs();
    renderSteps();
    show($('#step3'), true);
    show($('#step4'), true);
    $('#step3').scrollIntoView({ behavior: 'smooth', block: 'start' });
    JYUI.toast('已生成 ' + state.segs.length + ' 段提示词，每段约 30 秒，可直接改');
  }

  /* ---------------- 段渲染 ---------------- */
  function renderSegs() {
    var box = $('#seg-list');
    box.innerHTML = '';
    var prevSeg = null;
    state.segs.forEach(function (seg, i) {
      var p = segBase(state.base, seg, prevSeg);
      var total = JYEngine.totalDuration(p);
      var d = document.createElement('div');
      d.className = 'shot seg';
      d.innerHTML =
        '<div class="shot-head"><b>段 ' + (i + 1) + '</b><span class="seg-meta">' + p.shots.length + ' 镜 · 约 ' + (Math.round(total * 10) / 10) + ' 秒' +
        (i > 0 ? ' · 自动续接段 ' + i : ' · 开场段') + '</span>' +
        '<div class="acts">' +
        '<button class="btn btn-ghost btn-sm" data-copyseg="' + i + '">复制本段提示词</button>' +
        (state.segs.length > 1 ? '<button class="icon-btn" data-delseg="' + i + '" title="删除本段">✕</button>' : '') +
        '</div></div>' +
        '<div class="shot-body">' +
        '<div><label class="fl">本段情节（一行一拍，改完自动重新生成；想调镜头机位请用高级工作台）</label>' +
        '<textarea class="ta-xs" data-beats="' + i + '" rows="' + Math.max(2, seg.beats.length) + '">' + esc(seg.beats.join('\n')) + '</textarea></div>' +
        '<div class="outbox" style="margin-top:12px;min-height:120px"><pre id="segpre-' + i + '"></pre></div>' +
        '</div>';
      box.appendChild(d);
      paint($('#segpre-' + i, d), segText(p));
      prevSeg = seg;
    });

    $$('[data-beats]', box).forEach(function (el) {
      el.addEventListener('input', function () {
        var i = +el.dataset.beats;
        var beats = el.value.split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
        if (!beats.length) return;
        state.segs[i].beats = beats;
        renderSegText(i);
      });
    });
    $$('[data-copyseg]', box).forEach(function (b) {
      b.onclick = function () {
        if (!consume()) return;
        JYUI.copy(currentSegText(i0(b.dataset.copyseg)), '已复制段 ' + (+b.dataset.copyseg + 1) + ' 提示词');
      };
    });
    $$('[data-delseg]', box).forEach(function (b) {
      b.onclick = function () {
        state.segs.splice(+b.dataset.delseg, 1);
        renderSegs(); renderSteps();
      };
    });
    applyGate();
  }
  function i0(v) { return +v; }

  function currentSegText(i) {
    var prevSeg = i > 0 ? state.segs[i - 1] : null;
    return segText(segBase(state.base, state.segs[i], prevSeg));
  }
  function renderSegText(i) {
    var pre = document.getElementById('segpre-' + i);
    if (pre) paint(pre, currentSegText(i));
    // 段头时长跟随更新
    var p = segBase(state.base, state.segs[i], i > 0 ? state.segs[i - 1] : null);
    var meta = pre.closest('.shot').querySelector('.seg-meta');
    if (meta) meta.textContent = p.shots.length + ' 镜 · 约 ' + (Math.round(JYEngine.totalDuration(p) * 10) / 10) + ' 秒' + (i > 0 ? ' · 自动续接段 ' + i : ' · 开场段');
    renderSteps();
  }

  function segText(p) {
    /* buildPrompt 内部已包含续接块，不再手动拼接 */
    return JYEngine.buildPrompt(p, { lang: 'zh' });
  }

  function esc(v) {
    return String(v === undefined || v === null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function paint(box, text) { box.innerHTML = '<pre>' + esc(text) + '</pre>'; }

  /* ---------------- 完整步骤 ---------------- */
  function buildSteps() {
    var p0 = segBase(state.base, state.segs[0], null);
    var ref = JYEngine.buildRefPrompts(p0);
    var out = [];
    out.push('【第一步 · 出参考图】（视频开始前完成，3 张）');
    out.push('把下面的提示词依次粘贴到 GPT Image / 即梦 / MJ，先出角色，再出场景，最后出位置图。三张都齐了再抽视频。');
    out.push('');
    out.push(ref);
    out.push('');
    out.push('— — — — — — — — — — — — — — —');
    out.push('');
    out.push('【第二步 · 按段生成视频】共 ' + state.segs.length + ' 段，每段约 30 秒');
    out.push('每段提示词一次性整段投给视频模型。每段自带「续接块」接上一段尾帧，组末还带一个 0.5 秒的空间快照镜，供下一段起幅对位——不要删掉它。一镜没过就重抽那一镜，别的镜不动。');
    out.push('');
    state.segs.forEach(function (_, i) {
      out.push('═══ 段 ' + (i + 1) + ' / ' + state.segs.length + ' ═══');
      out.push('');
      out.push(currentSegText(i));
      out.push('');
    });
    out.push('— — — — — — — — — — — — — — —');
    out.push('');
    out.push('【第三步 · 剪辑合成】');
    out.push('1. 按段顺序拼接，段与段之间硬切，不加转场。');
    out.push('2. 通看一遍：人物的脸、服装、道具有没有串戏；串戏的镜头单独重抽。');
    out.push('3. 声音保留环境声，配乐后期自己加，别指望模型替你配。');
    out.push('');
    out.push('【抽卡记录】');
    out.push('段 | 镜 | 第几次 | 结果 | 改了什么');
    out.push('（重抽时填这里，两集之后就是你的命中手册）');
    out.push('');
    out.push('【拍前自检】');
    out.push('- [ ] 角色、场景、位置图三张参考图都齐了');
    out.push('- [ ] 每段的续接块确认过（尤其换了情节的那段）');
    out.push('- [ ] 每段末尾的 0.5 秒续接镜头没有被删掉');
    out.push('- [ ] 每段秒数与计划一致，段间动作接得上');
    out.push('- [ ] 画面里要出现的文字（名字、招牌、纸条）已写出具体内容，或明确写了模糊不可辨认');
    out.push('- [ ] 每镜核心动作不超过 2 个，拆信封、系绳这类高风险过程已跳过或单独拆镜');
    out.push('- [ ] 道具状态前后接得上（捆着/解开、在谁手里），动作与禁项没有自相矛盾');
    return out.join('\n');
  }

  function renderSteps() {
    paint($('#out-steps'), buildSteps());
    applyGate();
  }

  function buildPack() {
    var b = state.base;
    var out = [];
    out.push('# ' + b.title + ' · 镜语交付包（小白模式）');
    out.push('');
    out.push('> 生成时间：' + new Date().toLocaleString('zh-CN'));
    out.push('> 共 ' + state.segs.length + ' 段，每段约 30 秒。照「完整步骤」从上往下做即可。');
    out.push('');
    out.push('## 项目设定');
    out.push('- 画幅：' + b.aspect + ' · 60帧');
    out.push('- 年代：' + b.era);
    out.push('- 风格：' + b.look);
    out.push('- 场景：' + b.sceneDesc);
    out.push('- 固定物件：' + b.sceneProps);
    out.push('- 灯光：' + b.light);
    out.push('- 色彩 60:30:10：' + [b.palette.main, b.palette.sub, b.palette.acc].filter(Boolean).join(' / '));
    out.push('');
    out.push('## 角色');
    b.characters.forEach(function (c) { out.push('- **' + c.tag + '**　' + c.desc + '　（' + c.pos + '）'); });
    out.push('');
    out.push('## 故事原文');
    out.push('');
    out.push(state.story);
    out.push('');
    state.segs.forEach(function (_, i) {
      out.push('---');
      out.push('');
      out.push('## 段 ' + (i + 1));
      out.push('');
      out.push('本段情节：');
      state.segs[i].beats.forEach(function (x) { out.push('- ' + x); });
      out.push('');
      out.push('```text');
      out.push(currentSegText(i));
      out.push('```');
      out.push('');
    });
    out.push('---');
    out.push('');
    out.push('## 完整步骤');
    out.push('');
    out.push(buildSteps());
    return out.join('\n');
  }

  /* ---------------- 付费闸门 ---------------- */
  function isFree() { return !JYLicense.isPro() && JYLicense.trialLeft() <= 0; }

  function applyGate() {
    var locked = isFree();
    $$('#step3 .outbox, #step4 .outbox').forEach(function (box) {
      var pre = box.querySelector('pre');
      if (!pre) return;
      pre.classList.toggle('locked', locked);
      var pw = box.querySelector('.paywall');
      if (locked && !pw) {
        var d = document.createElement('div');
        d.className = 'paywall';
        d.innerHTML = '<div class="paywall-box"><h4>免费额度已用完</h4>' +
          '<p>免费体验 3 次复制 / 导出。解锁后不限次数。</p>' +
          '<button class="btn btn-primary btn-sm" data-activate>立即开通</button></div>';
        box.appendChild(d);
      } else if (!locked && pw) { pw.remove(); }
    });
    $$('#step3 [data-copyseg], #btn-pack, #btn-copyall').forEach(function (b) {
      b.disabled = locked; b.style.opacity = locked ? .4 : 1;
    });
    var pill = $('#status-pill');
    if (pill) {
      var lic = JYLicense.readLicense();
      if (lic) { pill.textContent = lic.tierName + (lic.expireAt ? ' · 至 ' + lic.expireAt.slice(0, 10) : ' · 永久'); pill.className = 'pill ok'; }
      else { pill.textContent = '试用剩余 ' + JYLicense.trialLeft() + ' 次'; pill.className = 'pill' + (JYLicense.trialLeft() <= 0 ? ' warn' : ''); }
    }
  }

  function consume() {
    if (JYLicense.isPro()) return true;
    if (JYLicense.trialLeft() <= 0) { JYUI.openPaywall(); return false; }
    JYLicense.useTrial();
    applyGate();
    return true;
  }

  /* ---------------- 导出 ---------------- */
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

  /* ---------------- 示例 ---------------- */
  var EXAMPLES = [
    '深夜，女孩回到外婆留下的老屋整理遗物。她在抽屉最底层翻出一沓信，最上面一封写着她的名字。她拆开信，只看了一行就停住了。「原来你都知道。」她轻声说。窗外开始下雨，她把信按顺序放回去，关了灯，把门轻轻带上。',
    '清晨六点，早餐店的老王照常拉开卷帘门。第一个客人还是那个赶头班车的年轻人，还是一份豆浆两根油条。今天年轻人付钱时少了两块，老王摆摆手说算了。年轻人愣了一下，第二天带来了一袋自己家种的橘子。',
    '男孩在天台练习告白的话，练了二十遍。她上来的时候，他一句话都没说出来。两个人并肩看了一会儿晚霞，她先开口：「你想说什么？」他深吸一口气，把手里那瓶汽水递了过去。'
  ];

  /* ---------------- 事件绑定 ---------------- */
  function bind() {
    $('#btn-start').onclick = startFromStory;
    $('#btn-regen2').onclick = function () {
      state.base = null;
      if (reparse()) { fillStep2(); JYUI.toast('已按故事重新提取主角与场景'); }
    };
    $('#btn-generate').onclick = function () {
      state.segs = [];
      $('#seg-list').innerHTML = '';
      generate();
    };
    $('#btn-replan').onclick = function () {
      state.segs = planSegments(state.story);
      renderSegs(); renderSteps();
      JYUI.toast('已按当前故事重新分段');
    };
    $('#btn-pack').onclick = function () {
      if (!consume()) return;
      download((state.base.title || '镜语') + '-交付包.md', buildPack());
      JYUI.toast('交付包已下载');
    };
    $('#btn-copyall').onclick = function () {
      if (!consume()) return;
      JYUI.copy($('#out-steps').querySelector('pre').textContent, '已复制完整步骤与全部提示词');
    };
    $('#ex-list').innerHTML = '';
    EXAMPLES.forEach(function (t, i) {
      var b = document.createElement('button');
      b.className = 'chip ex-chip';
      b.textContent = '示例 ' + (i + 1) + '：' + t.slice(0, 14) + '…';
      b.onclick = function () { $('#story').value = t; };
      $('#ex-list').appendChild(b);
    });
    document.addEventListener('jy:license', applyGate);
    applyGate();
  }

  bind();

  /* #demo：自动跑完整流程（演示 / 测试用） */
  if (location.hash === '#demo') {
    setTimeout(function () {
      $('#story').value = EXAMPLES[0];
      startFromStory();
      $('#btn-generate').click();
    }, 80);
  }
})();
