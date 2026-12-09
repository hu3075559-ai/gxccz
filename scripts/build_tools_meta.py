# -*- coding: utf-8 -*-
"""7 个中文工具的 SEO/GEO head 同步器。

设计原则（防串台）：
1. 每个工具读自己的 <slug>/meta.json，绝不共用全局模板；
2. 只改 <head> 内的 title / description / canonical / og / twitter / FAQ schema，
   不碰 <body>、业务 JS、样式——工具功能完全不受影响；
3. 只覆盖 meta.json 里「非空」的字段，留空 = 保持页面现状，
   所以本脚本可在找词前后反复运行，不会把现有已生效的 TDK 洗掉；
4. canonical 固定为 https://gxccz.com/<slug>/，由 url 字段控制，worker 不改。

用法：python3 scripts/build_tools_meta.py [--apply]
默认 dry-run 只打印将要改的字段；加 --apply 才写文件。
"""
import os, re, sys, json, html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOLS = ["daihuo", "jianli", "jingyu", "srt", "wenan", "xuanti", "zhuanxie"]
APPLY = "--apply" in sys.argv


def esc(s):
    return html.escape(s, quote=True)


def sub_meta(content, name, value, attr="content"):
    """替换 <meta name|property="..." ...> 的指定属性；不存在则不新增。"""
    pat = re.compile(r'(<meta\s+(?:name|property)="%s"[^>]*?\b%s=")([^"]*)(")' % (re.escape(name), re.escape(attr)), re.I)
    return pat.sub(lambda m: m.group(1) + esc(value) + m.group(3), content)


def build_faq_ld(faqs):
    if not faqs:
        return None
    return json.dumps({
        "@context": "https://schema.org", "@type": "FAQPage",
        "mainEntity": [{"@type": "Question", "name": q["q"],
                        "acceptedAnswer": {"@type": "Answer", "text": q["a"]}} for q in faqs],
    }, ensure_ascii=False)


def sync(slug):
    meta_path = os.path.join(ROOT, slug, "meta.json")
    page_path = os.path.join(ROOT, slug, "index.html")
    if not (os.path.exists(meta_path) and os.path.exists(page_path)):
        return "SKIP (缺文件)"
    cfg = json.load(open(meta_path, encoding="utf-8"))
    s = open(page_path, encoding="utf-8", errors="replace").read()
    head_end = s.find("</head>")
    if head_end < 0:
        return "SKIP (无 head)"
    head, body = s[:head_end], s[head_end:]
    changes = []

    def setval(label, fn):
        nonlocal head
        before = head
        head = fn(head)
        if head != before:
            changes.append(label)

    title = cfg.get("title", "").strip()
    if title:
        setval("title", lambda h: re.sub(r"(<title>)(.*?)(</title>)",
                                        lambda m: m.group(1) + esc(title) + m.group(3), h, count=1, flags=re.S))

    desc = cfg.get("description", "").strip()
    if desc:
        setval("description", lambda h: sub_meta(h, "description", desc))

    url = cfg.get("url", "").strip()
    if url:
        setval("canonical", lambda h: re.sub(
            r'(<link\s+rel="canonical"\s+href=")([^"]*)(")',
            lambda m: m.group(1) + esc(url) + m.group(3), h, count=1, flags=re.I))

    og = cfg.get("og") or {}
    og_title = (og.get("title") or "").strip()
    og_desc = (og.get("description") or "").strip()
    og_url = (og.get("url") or "").strip()
    if og_title:
        setval("og:title", lambda h: sub_meta(h, "og:title", og_title))
        setval("twitter:title", lambda h: sub_meta(h, "twitter:title", og_title))
    if og_desc:
        setval("og:description", lambda h: sub_meta(h, "og:description", og_desc))
        setval("twitter:description", lambda h: sub_meta(h, "twitter:description", og_desc))
    if og_url:
        setval("og:url", lambda h: sub_meta(h, "og:url", og_url))

    ld = build_faq_ld(cfg.get("faq") or [])
    if ld is not None:
        def replace_faq(h):
            if re.search(r'<script\s+type="application/ld\+json">\s*\{[^}]*"FAQPage"', h, re.S):
                return re.sub(
                    r'(<script\s+type="application/ld\+json">)\s*\{.*?"FAQPage".*?\}\s*(</script>)',
                    lambda m: m.group(1) + ld + m.group(2), h, count=1, flags=re.S)
            return h
        setval("FAQ schema", replace_faq)

    if APPLY and changes:
        open(page_path, "w", encoding="utf-8").write(head + body)
    return ("APPLY " if APPLY else "DRY   ") + (", ".join(changes) if changes else "无变化(保持现状)")


for t in TOOLS:
    print("%-10s %s" % (t, sync(t)))
print("\n提示：默认 dry-run；确认无误后加 --apply 才写入。")
