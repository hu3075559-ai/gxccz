/* 选题罗盘 — 13 大爆款元素扫描器
 * 源自领航计划手册第九章：13元素 × 马斯洛三层（生存/发展/超越）
 * 输入：标题/选题/口播稿片段 → 输出：命中元素、需求层级、情绪、改进建议
 */
(function (global) {
  'use strict';

  /* 13 大元素定义：id, label, layer, desc, 检测词 */
  var ELEMENTS = [
    { id: 'cost',    label: '成本',   layer: '生存', desc: '赚钱/省钱/避坑——最硬的生存需求', words: ['钱', '价格', '免费', '省', '亏', '赚', '元', '折', '成本', '预算', '平价', '贵', '性价比'] },
    { id: 'worst',   label: '最差',   layer: '生存', desc: '踩坑/翻车/最惨——恐惧驱动避害', words: ['最差', '惨', '翻车', '踩坑', '千万别', '后悔', '避雷', '教训', '血亏', '别再', '翻大车'] },
    { id: 'hormone', label: '荷尔蒙', layer: '生存', desc: '颜值/身材/暧昧——原始本能', words: ['颜值', '身材', '恋爱', '暧昧', '老公', '老婆', '对象', '分手', '相亲', '暧昧', '小三', '异性', '上头'] },
    { id: 'crowd',   label: '人群',   layer: '发展', desc: '「这说的就是我」——身份代入', words: ['宝妈', '打工人', '老板', '大学生', '毕业生', '新手', '小白', '普通人', '中年', '年轻人', '体制内', '创业者', '家长', '婆婆', '公婆', '岳母', '丈母娘', 'hr', '老师', '店长', '员工'] },
    { id: 'scene',   label: '场景',   layer: '发展', desc: '具体时间地点——画面感带来代入', words: ['深夜', '凌晨', '早上', '月底', '聚会', '办公室', '家里', '医院', '地铁', '考场', '直播间', '年会', '饭局'] },
    { id: 'data',    label: '数据',   layer: '发展', desc: '具体数字——可信度与冲击力', words: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '万', '亿', '%', '倍', '斤', '块', '天', '年'] },
    { id: 'compare', label: '对比',   layer: '发展', desc: '差距/反差——认知失调产生停留', words: ['对比', 'vs', '以前', '现在', '别人', '差距', '反差', '一边', '却', '居然', '竟然', '同样是', '直到', '后来', '这一次', '换', '落后'] },
    { id: 'reverse', label: '反向操作', layer: '超越', desc: '反常识/别再做X——好奇+权威反叛', words: ['反而', '其实不用', '真相', '反过来', '并不是', '恰恰', '根本不是', '都说', '误导', '错了'] },
    { id: 'nostalgia', label: '怀旧', layer: '超越', desc: '小时候/当年——集体记忆', words: ['小时候', '当年', '90后', '80后', '童年', '以前', '老一辈', '过去', '从前', '那时候'] },
    { id: 'weird',   label: '奇葩',   layer: '超越', desc: '离谱/第一次见——新奇刺激', words: ['离谱', '奇葩', '第一次见', '绝了', '无语', '惊了', '炸锅', '看呆', '傻眼'] },
    { id: 'top',     label: '头牌',   layer: '超越', desc: '第一/天花板——慕强心理', words: ['第一', '最强', '天花板', '头部', 'no.1', '顶级', '巅峰', '第一人', '榜首'] },
    { id: 'bigword', label: '高维词汇', layer: '超越', desc: '认知/底层逻辑/规则——认知升级感', words: ['认知', '底层逻辑', '规则', '维度', '思维', '本质', '逻辑', '框架', '方法论', '范式'] },
    { id: 'hookq',   label: '钩子问题', layer: '超越', desc: '以问题开场——制造认知缺口', words: ['？', '为什么', '怎么', '如何', '凭什么', '什么', '难道', '到底'] }
  ];

  var EMOTIONS = [
    { label: '愤怒', words: ['气死', '凭什么', '无语', '离谱', '过分', '欺负', '坑', '恶心', '忍不了', '闭嘴', '吵架', '顶回来', '骂', '怼'] },
    { label: '恐惧', words: ['怕', '危险', '亏', '焦虑', '慌', '后悔', '踩坑', '翻车', '裁员', '失业', '生病', '失眠', '睡不着'] },
    { label: '愉悦', words: ['爽', '舒服', '治好', '终于', '轻松', '太棒', '香', '解压'] },
    { label: '共鸣', words: ['我也是', '谁懂', '破防', '泪目', '就是我', '真实', '扎心', '戳中'] },
    { label: '委屈', words: ['不敢说', '没人懂', '白干', '委屈', '没人看见', '不好意思'] }
  ];

  /* 风险词：不计入 13 元素，单独提醒（广告法/收益承诺/引流敏感） */
  var RISK_GROUPS = [
    { label: '广告法敏感', words: ['国家级', '世界级', '百分百', '100%', '根治', '包治', '永久有效', '全网最低', '销量第一', '排名第一', '独一无二', '绝对有效'] },
    { label: '收益承诺', words: ['稳赚', '躺赚', '暴富', '月入过万', '月入十万', '日入过千', '轻松赚', '保本', '零风险', '包回本', '稳赚不赔'] },
    { label: '引流敏感', words: ['加微信', '加我微信', '私信领取', '私信我发你', '免费领取', '扫码进群', '点击链接购买', '下单立减'] }
  ];

  /* 开头三秒钩子：只看前 18 个字 */
  function hookCheck(t) {
    var head = t.slice(0, 18);
    var feats = [];
    if (/[？?]/.test(head) || /^(为什么|怎么|凭什么|难道|到底|谁|什么)/.test(head)) feats.push('疑问开场');
    if (/\d/.test(head)) feats.push('数字冲击');
    if (/(千万别|别再|停止|警告|注意|错了|后悔|避雷)/.test(head)) feats.push('警告拦截');
    if (/(宝妈|打工人|老板|大学生|新手|小白|普通人|中年|年轻人|姐妹|兄弟|家长|创业者|妈妈|爸爸|女生|男生)/.test(head)) feats.push('点名人群');
    if (/^(我|咱)/.test(head)) feats.push('第一人称');
    var level = feats.length >= 2 ? '强' : feats.length === 1 ? '中' : '弱';
    return { head: head, feats: feats, level: level };
  }

  /* 一键改标题：按缺失元素套框，【】里是留给用户填的真实信息 */
  function buildRewrites(t, misses) {
    var seg = t.split(/[，。！？!?；;]/)[0];
    var core = (seg.length >= 8 ? seg : t.replace(/[。！!？?……]+$/, '')).slice(0, 30);
    if (!core) return [];
    var has = function (id) { return misses.some(function (e) { return e.id === id; }); };
    var out = [];
    if (has('crowd')) out.push({ label: '点名人群版', text: '给所有【你的人群】：' + core });
    if (has('data')) out.push({ label: '数字版', text: core + '，第【3】点最要命' });
    if (has('hookq')) out.push({ label: '疑问钩子版', text: '为什么' + core.slice(0, 26) + '？' });
    if ((has('compare') || has('reverse')) && out.length < 3) out.push({ label: '反差版', text: '都说【常规说法】，其实恰恰相反：' + core });
    if (has('scene') && out.length < 3) out.push({ label: '场景版', text: '【深夜下班后】，' + core });
    if (has('worst') && out.length < 3) out.push({ label: '避坑版', text: core + '，这是我交过最贵的学费' });
    if (has('cost') && out.length < 3) out.push({ label: '成本版', text: core + '，一年能省下【一笔钱】' });
    return out.slice(0, 3);
  }

  function analyze(text) {
    var t = String(text || '').trim();
    var lower = t.toLowerCase();
    var hits = [], misses = [];
    ELEMENTS.forEach(function (el) {
      var found = el.words.some(function (w) {
        return w === '?' ? t.indexOf('？') >= 0 : lower.indexOf(w.toLowerCase()) >= 0;
      });
      if (found) hits.push(el); else misses.push(el);
    });

    /* 情绪识别 */
    var emo = null;
    for (var i = 0; i < EMOTIONS.length; i++) {
      if (EMOTIONS[i].words.some(function (w) { return t.indexOf(w) >= 0; })) { emo = EMOTIONS[i].label; break; }
    }

    /* 层级判断：命中的元素里最高层级 */
    var layers = hits.map(function (e) { return e.layer; });
    var layer = layers.indexOf('超越') >= 0 ? '超越层（自我实现）'
              : layers.indexOf('发展') >= 0 ? '发展层（身份共鸣）'
              : layers.indexOf('生存') >= 0 ? '生存层（趋利避害）'
              : '未命中明确层级';

    /* 评分：命中数为主，生存层元素权重更高 */
    var score = 0;
    hits.forEach(function (e) { score += e.layer === '生存' ? 2 : 1; });
    score = Math.min(20, score);

    /* 改进建议 */
    var tips = [];
    if (!hits.some(function (e) { return e.id === 'data'; }))
      tips.push('缺「数据」：加一个具体数字（「涨了53.5%」「瘦了30斤」「亏了3万」），数字比形容词可信十倍。');
    if (!hits.some(function (e) { return e.id === 'crowd'; }))
      tips.push('缺「人群」：标题里点明是给谁的（「宝妈」「打工人」「开店三年的老板」），让人一秒代入。');
    if (!hits.some(function (e) { return e.id === 'compare'; }) && !hits.some(function (e) { return e.id === 'reverse'; }))
      tips.push('缺「对比/反向」：制造反差（「别人X我却Y」「都说X，其实根本不是」），没有反差就没有停留。');
    if (!hits.some(function (e) { return e.id === 'scene'; }))
      tips.push('缺「场景」：把抽象痛点放进具体场景（「深夜十一点的办公室」「开家长会那天」），画面感决定代入感。');
    if (!hits.some(function (e) { return e.id === 'hookq'; }) && !hits.some(function (e) { return e.id === 'worst'; }))
      tips.push('缺「钩子」：开头用疑问句或警告句（「为什么…？」「千万别再…」），给用户一个停下来的理由。');
    if (!emo)
      tips.push('情绪不明：全篇没有明确情绪词。要么戳痛点（愤怒/恐惧），要么给情绪价值（共鸣/治愈）——没有情绪就没有动作。');
    if (t.length < 12)
      tips.push('文本太短：信息不足，建议输入完整标题或口播稿开头 30 秒的内容再扫。');

    var grade = score >= 9 ? 'A（爆款相强）' : score >= 5 ? 'B（值得做，补元素）' : score >= 2 ? 'C（元素太薄）' : 'D（重写）';

    /* 风险词扫描 */
    var risks = [];
    RISK_GROUPS.forEach(function (g) {
      var found = g.words.filter(function (w) { return t.indexOf(w) >= 0; });
      if (found.length) risks.push({ label: g.label, words: found });
    });

    return {
      hits: hits, misses: misses, emotion: emo, layer: layer,
      score: score, grade: grade, tips: tips,
      hitCount: hits.length, total: ELEMENTS.length,
      risks: risks, hook3: hookCheck(t), rewrites: buildRewrites(t, misses)
    };
  }

  global.XTScanner = {
    ELEMENTS: ELEMENTS,
    analyze: analyze
  };
})(window);
