/* 镜语 engine v2 — 把结构化输入拼成「分镜大纲」与「六段式视频提示词」
 * 输出格式对齐 Seedance / 即梦 长视频抽卡实践：
 *   每组 30 秒左右，镜头 = 机位/前景/背景/动作①…/台词/语气/声音/⚠️禁项
 *   组末统一收口 = 风格 / 灯光 / 色彩 60:30:10 / 人物·表演·道具连续性 / 声音 / 质感 / 帧率·时长
 * v2 升级（对齐阿初爆款库 2026-09~11 实拍迭代）：
 *   1. 组末自动追加 0.5s 续接镜头（45度俯瞰空间位置快照），p.bridge / opt.bridge 可关
 *   2. 逐镜硬切禁令带目标镜号，组末镜指向「下一组首镜」
 *   3. 机位行收口：焦点锁定主角色 + 「正常速度，慢动作比例0%」
 *   4. 镜头级声音兜底：未填 sound 时按对白/换气/衣料/soundKeep 自动生成
 *   5. 场景含人群词时自动加「背景人群为匿名路人」禁令
 *   6. 支持 propChain 道具状态链、startSpace 起始空间段
 *   7. 参考图提示词加 MJ 参数尾（--ar --style raw --s 150）与纪实摄影约束
 *   8. 大纲首行带机位运动与「｜慢动作0%」
 */
(function (global) {
  'use strict';

  var CIRCLED = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩', '⑪', '⑫', '⑬', '⑭', '⑮', '⑯', '⑰', '⑱', '⑲', '⑳'];

  function num(v) {
    var n = parseFloat(v);
    return isNaN(n) ? 0 : n;
  }
  function r2(n) { return Math.round(n * 10) / 10; }
  function lensLabel(v) {
    if (v === null || v === undefined || v === '') return '标准';
    var s = String(v).trim();
    if (/^\d+(\.\d+)?$/.test(s)) return s + 'mm';
    return s;
  }
  function lines(text) {
    return String(text || '').split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
  }
  function endDot(s) {
    s = String(s || '').trim();
    if (!s) return '';
    return /[。！？.!?；;…”"']$/.test(s) ? s : s + '。';
  }
  function totalDuration(p) {
    return (p.shots || []).reduce(function (a, s) { return a + num(s.dur); }, 0);
  }

  /* ---------- 分镜大纲 ---------- */
  function shotOutline(shot, idx) {
    var o = [];
    var head = r2(num(shot.dur)) + 's' + lensLabel(shot.lens) + (shot.mount || '手持') +
      (shot.camMove && shot.camMove !== '不动' ? '·' + shot.camMove.replace(/^只有/, '') : '') + '｜慢动作0%';
    o.push(head);

    var dir = [];
    if (shot.camPos) dir.push('摄影机' + shot.camPos);
    if (shot.angle) dir.push(shot.angle);
    if (shot.framing) dir.push('拍' + shot.framing);
    if (shot.subjectPos) dir.push(shot.subjectPos);
    var l2 = endDot(dir.join('，'));
    if (shot.fg) l2 += shot.fg + '位于虚化前景。';
    o.push(l2);

    lines(shot.actions).forEach(function (a) { o.push(endDot(a)); });

    (shot.lines || []).forEach(function (ln) {
      if (!ln || (!ln.zh && !ln.en)) return;
      var who = ln.who || '';
      var body = ln.en ? '"' + ln.en + '"' : '"' + (ln.zh || '') + '"';
      if (ln.zh && ln.en) body += '（' + ln.zh + '）';
      o.push((who ? who : '') + (ln.tone ? '（' + ln.tone + '）' : '') + '：' + body);
    });

    return o.join('\n');
  }

  function buildOutline(p, opt) {
    opt = opt || {};
    var bridgeOn = opt.bridge !== undefined ? !!opt.bridge : p.bridge !== false;
    var parts = [];
    var head = [];
    if (p.title) head.push('【' + p.title + '】');
    head.push('共 ' + (p.shots || []).length + ' 个镜头' + (bridgeOn ? ' + 1 个 0.5s 续接镜头' : '') + '，总时长约 ' + r2(totalDuration(p) + (bridgeOn ? 0.5 : 0)) + ' 秒。');
    parts.push(head.join('\n'));
    (p.shots || []).forEach(function (s, i) {
      parts.push('--- 镜头 ' + (i + 1) + ' ---\n' + shotOutline(s, i));
    });
    if (bridgeOn) {
      var tags = (p.characters || []).filter(function (c) { return c && c.tag; }).map(function (c) { return c.tag; });
      if (tags.length) {
        parts.push('--- 续接镜头（0.5秒，组末空间快照） ---\n0.5s 续接镜头 45度俯瞰 只拍摄' + tags.join(' ') +
          '的空间位置 ' + tags.join('在左 ') + '在右 /不拍整个房间');
      }
    }
    return parts.join('\n\n');
  }

  /* ---------- 六段式视频提示词 ---------- */
  function charBlock(p) {
    var arr = (p.characters || []).filter(function (c) { return c && (c.tag || c.desc); });
    if (!arr.length) return '';
    return arr.map(function (c) {
      return (c.tag ? c.tag + '：' : '') + (c.desc || '');
    }).join('\n');
  }

  var CROWD_RE = /(人群|路人|客人|顾客|宾客|观众|群众|侍从|村民|贵族|学生|食客|酒客)/;

  function focusTarget(p, shot) {
    /* 焦点默认锁定本镜景别/占位里点名的角色，否则锁定第一位主角 */
    var s = (shot && (shot.framing || '') + (shot.subjectPos || '')) || '';
    var m = s.match(/(?:^|[^A-Za-z])([A-Z])(?=[^A-Za-z]|$)/);
    if (m) return m[1];
    var c = (p.characters || []).filter(function (x) { return x && x.tag; })[0];
    return (c && c.tag) || '主体';
  }

  function shotBlock(shot, idx, p, annotate, totalShots) {
    var o = [];
    var A = function (t) { if (annotate) o.push('// ' + t); };

    o.push('【镜头' + (idx + 1) + '】（' + r2(num(shot.dur)) + '秒）');
    A('时长决定节奏。动作片 1-2 秒一镜，情绪戏可以 5-8 秒一镜到底。');

    var mach = [];
    mach.push(lensLabel(shot.lens));
    if (shot.camPos) mach.push('摄影机' + shot.camPos);
    if (shot.angle) mach.push(shot.angle);
    if (shot.framing) mach.push('拍' + shot.framing);
    if (shot.subjectPos) mach.push(shot.subjectPos);
    var machLine = mach.join('，');
    machLine += '。' + (shot.mount || '手持') + (shot.camMove ? '，' + shot.camMove : '，只有轻微自然晃动') +
      '。焦点保持在' + (shot.focus || focusTarget(p, shot)) + '身上。全镜一镜到底，无内部剪切。正常速度，慢动作比例0%。';
    o.push('机位：' + endDot(machLine));
    A('机位 = 焦段 + 机位点 + 角度 + 景别 + 人物占位。这五个要素写全，AI 才不会自己乱换机位。');

    if (shot.fg) o.push('前景：' + endDot(shot.fg));
    if (shot.bg) o.push('背景：' + endDot(shot.bg));

    var acts = lines(shot.actions);
    var ln = (shot.lines || []).filter(function (x) { return x && (x.zh || x.en); })[0];
    if (acts.length || ln) {
      o.push('动作：');
      var n = 0;
      acts.forEach(function (a) {
        o.push(CIRCLED[n++] + endDot(a));
      });
      if (ln) {
        var who = ln.who || '';
        var quote = ln.en ? '"' + ln.en + '"' : '"' + (ln.zh || '') + '"';
        o.push(CIRCLED[n++] + who + '台词：' + quote);
        if (ln.tone) o.push(CIRCLED[n++] + '语气：' + endDot(ln.tone));
      }
      A('动作必须逐拍拆开写，一拍一行。AI 看不懂"两人交谈"，只看得懂"她抬手、停住、垂眼"。');
    }

    /* ⚠️禁项：用户自定义 + 组末转场禁令（带目标镜号）+ 人群匿名禁令（自动检测） */
    var isLast = idx === (totalShots || 0) - 1;
    var trans = isLast
      ? '本镜为组末镜——镜头结束后硬切至下一组首镜，禁止叠化、淡入淡出、擦除及任何转场效果。'
      : '镜头末尾硬切至镜头' + (idx + 2) + '——禁止叠化、淡入淡出、擦除及任何转场效果。';
    var ws = (shot.warns || []).map(function (w) {
      return String(w || '').trim().replace(/^⚠️\s*/, '');
    }).filter(Boolean);
    if (!ws.some(function (w) { return /硬切|转场/.test(w); })) ws.push(trans);
    var crowdHit = CROWD_RE.test((p.sceneDesc || '') + (shot.bg || '') + (p.sceneProps || ''));
    if (crowdHit) ws.push('背景人群为匿名路人，禁止任何声明角色随机混入。');
    if (!(shot.warns || []).length) {
      ws.unshift('人物位置、朝向与持物在全镜内不变，动作起点有明确着力点。');
    }
    ws.forEach(function (t) { o.push('⚠️' + endDot(t)); });
    A('⚠️ 段是最提效的部分：把这一镜最容易崩的地方显式禁止掉，抽卡命中率会明显上升。');

    if (shot.sound) {
      o.push('声音：' + endDot(shot.sound));
    } else {
      var snd = [];
      var ln0 = (shot.lines || []).filter(function (x) { return x && (x.zh || x.en); })[0];
      if (ln0) snd.push('保留' + (ln0.who || '角色') + '的对白与口型同步');
      snd.push('自然换气与衣料摩擦');
      snd.push(p.soundKeep ? p.soundKeep : '环境物件轻响');
      o.push('声音：' + endDot(snd.join('、')) + '不增加情绪强调音效。');
    }
    return o.join('\n');
  }

  function closingBlock(p, extra) {
    var o = [];
    var aspect = p.aspect || '16:9';
    var shape = aspect === '9:16' ? '竖屏' : (aspect === '2.39:1' ? '宽银幕' : '横屏');
    var head = [aspect + shape];
    if (p.era) head.push(p.era);
    if (p.look) head.push(p.look);
    var parts = [head.join('，') + '。'];
    var cb = charBlock(p);
    if (cb) parts.push('角色面容与服装遵循角色参考：' + cb.replace(/\n/g, '；') + '。');
    if (p.sceneProps) parts.push('保留场景中的' + p.sceneProps + '。');
    if (p.banStyle) parts.push('禁' + p.banStyle.replace(/^禁/, '') + '。');
    if (p.grade) parts.push(endDot(p.grade));
    o.push('风格：' + parts.join(''));

    if (p.light) o.push('灯光：' + endDot(p.light));

    if (p.palette && (p.palette.main || p.palette.sub || p.palette.acc)) {
      var c = [];
      if (p.palette.main) c.push(p.palette.main + '为主');
      if (p.palette.sub) c.push(p.palette.sub + '为辅');
      if (p.palette.acc) c.push(p.palette.acc + '小面积点缀');
      o.push('色彩：60:30:10——' + c.join('；') + '。');
    }

    var pos = [];
    if (p.posContinuity) pos.push(p.posContinuity);
    (p.characters || []).forEach(function (c) {
      if (c.pos) pos.push((c.tag || '') + '全组' + c.pos);
    });
    if (pos.length) o.push('人物与位置连续性：' + endDot(pos.join('。')));

    if (p.actContinuity) o.push('表演连续性：' + endDot(p.actContinuity));
    if (p.propContinuity) o.push('道具连续性：' + endDot(p.propContinuity));
    if (p.propChain) o.push('道具状态链：' + endDot(String(p.propChain).replace(/\s*→\s*/g, ' → ')));

    var snd = [];
    if (p.soundKeep) snd.push('保留' + p.soundKeep);
    if (p.soundBan) snd.push('禁止' + p.soundBan);
    if (snd.length) o.push('声音：' + endDot(snd.join('；')));

    o.push('皮肤、发丝、衣料、木材、石材与金属质感真实。每人一头、一脸、一身。所有拿取先建立真实接触，放置先接触承托面再松手。');
    o.push('禁身份漂移、人物复制、肢体复制、道具复制、穿模、瞬移、悬浮、滑行与变焦。禁参考图文字、编号、分格线、黑色遮挡块、白底陈列背景及任何字幕进入画面。');
    o.push((p.fps || 60) + '帧。');
    o.push(r2(totalDuration(p) + (extra || 0)) + '秒。');
    return o.join('\n');
  }

  /* 0.5s 续接镜头 —— 组末空间位置快照（10/10 续接法更新）
   * 下一组的起幅直接以这一镜为依据，杜绝跨组空间漂移 */
  function bridgeShot(p, idx) {
    var chars = (p.characters || []).filter(function (c) { return c && c.tag; });
    if (!chars.length) return '';
    var o = [];
    o.push('【镜头' + idx + '】（0.5秒，续接镜头）');
    o.push('机位：广角，45度俯瞰，固定机位，不带任何运动。正常速度，慢动作比例0%。');
    o.push('动作：');
    o.push('①全景，45度俯瞰，只记录' + chars.map(function (c) { return c.tag; }).join('、') +
      '当前的空间位置：' + chars.map(function (c) { return c.tag + '在' + (c.pos || '场景中'); }).join('，') +
      '。不拍整个房间，不拍面部细节，不带机位运动，无对白。');
    return o.join('\n');
  }

  function buildPrompt(p, opt) {
    opt = opt || {};
    var annotate = !!opt.annotate;
    var bridgeOn = opt.bridge !== undefined ? !!opt.bridge : p.bridge !== false;
    var o = [];
    var cont = buildContinuity(p);
    if (cont) o.push(cont);
    var cb = charBlock(p);
    if (cb) o.push('【角色】\n' + cb);

    var sc = [];
    if (p.sceneDesc) sc.push(endDot(p.sceneDesc));
    if (p.sceneProps) sc.push('保留' + p.sceneProps + '。');
    if (sc.length) o.push('【场景与关键物品】\n' + sc.join('\n'));

    var us = [];
    var hasLine = (p.shots || []).some(function (s) { return (s.lines || []).some(function (l) { return l && (l.zh || l.en); }); });
    us.push(opt.lang === 'zh' ? '对白为中文，口型自然同步，语速正常。' : (hasLine ? '对白为英文，口型同步。' : '全组无对白。'));
    if (p.soundKeep) us.push('保留' + p.soundKeep + '。');
    if (p.soundBan) us.push('禁止' + p.soundBan + '。');
    if (p.mood) us.push('表演主线：' + endDot(p.mood));
    us.push('多机位剪辑。各镜头内部一镜到底，镜头之间硬切。');
    o.push('【统一声音与表演】\n' + us.join('\n'));

    if (p.startSpace) o.push('【起始空间】\n' + endDot(p.startSpace));

    var shots = p.shots || [];
    shots.forEach(function (s, i) {
      o.push(shotBlock(s, i, p, annotate, shots.length));
    });
    if (bridgeOn) {
      var bs = bridgeShot(p, shots.length + 1);
      if (bs) o.push(bs);
    }

    o.push(closingBlock(p, bridgeOn ? 0.5 : 0));
    return o.join('\n\n');
  }

  /* ---------- 续接块 ---------- */
  function buildContinuity(p) {
    var c = p.continuity || {};
    if (!c.on) return '';
    var o = [];
    o.push('【续接·本组接上一组尾帧】');
    if (c.frame) o.push('上一组尾帧的空间：' + endDot(c.frame));
    if (c.action) o.push('上一组尾帧的动作：' + endDot(c.action));
    if (c.light) o.push('上一组尾帧的光线：' + endDot(c.light));
    o.push('本组要求：');
    o.push('1. 首镜机位与上一组尾帧的机位差不超过 45°，禁止跳到轴线另一侧。');
    o.push('2. 首镜第一拍承接上一组最后一个动作的「下一拍」，禁止重新起势。');
    o.push('3. 首镜光源方向与色温沿用尾帧，允许因人物移动自然变化，不允许换灯。');
    o.push('4. 服装褶皱、头发散乱程度、手上持物、桌面残留物，沿用尾帧状态。');
    o.push('5. 若必须换景，用一次硬切加一个中景交代空间，不要用叠化过渡。');
    return o.join('\n');
  }

  /* ---------- 参考图提示词（英文，直接投喂出图模型） ---------- */
  function refChar(c, p) {
    var head = 'Create a horizontal 16:9 ' + (p.era || 'cinematic') + ' character reference sheet in ultra-photorealistic live-action photography style.';
    return [
      head,
      '',
      'Every panel must show exactly the same person. Facial anatomy, bone structure, age, hairstyle, hair color, eye color, costume and body proportions must stay completely consistent across the whole sheet.',
      '',
      'The character is ' + (c.tag || 'A') + ', ' + (c.desc || '') + '.',
      '',
      'Use this exact layout:',
      'LEFT SECTION — about 28%: a large head-and-shoulders beauty portrait, subtle three-quarter view, 85mm portrait lens, shallow depth of field. Emphasize realistic skin texture, pores and fine flyaway hair.',
      'CENTER SECTION — about 34%: two full-body views of the same character side by side, one front and one back. Both must be complete from head to toe with no cropping, identical proportions.',
      'RIGHT SECTION — about 38%: a 2×2 grid of head-and-shoulders portraits using the same camera position, crop, lighting, hairstyle and costume. Top left: restrained smile. Top right: controlled, determined anger. Bottom left: moist eyes, vulnerable and sorrowful. Bottom right: open, joyful laugh.',
      '',
      'Background: a clean warm-grey studio wall. Separate the sections with thin white lines. Soft overcast window light from the upper left, subtle rim light around the hair. Low-saturation classical tones, premium film-casting portrait look, real fabric folds and high-resolution detail.',
      '',
      'Do not change identity, face shape, hair color, hairstyle, costume or accessories between panels. No additional people, duplicate limbs, incorrect anatomy, modern elements, anime styling, artificial plastic skin, watermarks or unrelated text.',
      '',
      'The output must look like an unretouched documentary photography contact sheet.',
      '',
      '--ar 16:9 --style raw --s 150'
    ].join('\n');
  }

  function refScene(p) {
    var o = [];
    o.push('Create a cinematic still of ' + (p.sceneDesc || '') + '.');
    o.push('The frame is empty — no people, no silhouettes.');
    o.push('Camera: 24-28mm wide lens, eye level, deep focus, framing the whole space so the layout is readable.');
    if (p.light) o.push('Lighting: ' + p.light);
    if (p.sceneProps) o.push('Include these fixed landmarks, each clearly readable and never overlapping the others: ' + p.sceneProps + '.');
    if (p.palette && (p.palette.main || p.palette.sub)) {
      o.push('Palette: ' + [p.palette.main, p.palette.sub, p.palette.acc].filter(Boolean).join(' / ') + ', low saturation, 60:30:10 balance.');
    }
    o.push('Historically believable materials with real wear and dirt. HDR, subtle 35mm film grain, grounded photorealism, cinematic production design. Unretouched documentary photography look.');
    o.push('Do not include people, modern furniture, electric lighting, text, watermarks, lens flares or exaggerated VFX.');
    o.push('');
    o.push('--ar 16:9 --style raw --s 150');
    return o.join('\n');
  }

  function refSpace(p) {
    var who = (p.characters || []).map(function (c) { return c.tag || '?'; }).filter(Boolean);
    var o = [];
    o.push('Create a top-down layout diagram of ' + (p.sceneDesc || '') + '.');
    o.push('It shows only spatial relationships, not a finished shot: the position, orientation and relative distance of ' + (who.join(' and ') || 'the characters') + ', plus the fixed landmarks (' + (p.sceneProps || '') + ').');
    o.push('Render it as a clean orthographic / isometric plan: thin outlines, flat even ambient light, no strong directional lighting, no mood grading, nothing that could be mistaken for the final shot\'s lighting or camera angle.');
    o.push('Do not place any character against a wall. Keep at least one body-width of empty floor behind each of them, and keep the camera distance readable.');
    o.push('High resolution with clean edges — no blur, no noise, no grain. No text labels other than the character letters. No people rendered as real figures; use simple marked positions.');
    return o.join('\n');
  }

  function buildRefPrompts(p, opt) {
    opt = opt || {};
    var en = opt.lang !== 'zh';
    var out = [];
    out.push(en ? '// 参考图提示词 · 直接粘贴到 GPT Image / 即梦 / MJ\n// 先出角色，再出场景，最后出位置图。三张都齐了再抽视频。'
               : '// 参考图提示词（英文，为出图模型准备）');
    out.push('');
    var chars = (p.characters || []).filter(function (c) { return c && (c.tag || c.desc); });
    chars.forEach(function (c, i) {
      out.push('【参考图 ' + (i + 1) + ' · 角色 ' + (c.tag || '') + '】');
      out.push(refChar(c, p));
      out.push('');
    });
    out.push('【参考图 ' + (chars.length + 1) + ' · 场景空间图】');
    out.push(refScene(p));
    out.push('');
    out.push('【参考图 ' + (chars.length + 2) + ' · 空间位置图】');
    out.push(refSpace(p));
    return out.join('\n');
  }

  /* ---------- 模板填充 ---------- */
  function fill(tpl, map) {
    return String(tpl || '').replace(/\{\{(\w+)\}\}/g, function (m, k) {
      var v = map[k];
      return v === undefined || v === null || v === '' ? '〔' + k + '〕' : v;
    });
  }

  global.JYEngine = {
    buildOutline: buildOutline,
    buildPrompt: buildPrompt,
    buildContinuity: buildContinuity,
    buildRefPrompts: buildRefPrompts,
    fill: fill,
    totalDuration: totalDuration,
    shotOutline: shotOutline
  };
})(window);
