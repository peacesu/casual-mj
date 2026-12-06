# 把 src/ 裡的原始碼組成網站首頁 index.html（放在上一層）
# 用法：在 yinjia-mahjong 資料夾執行  python src/build.py
import pathlib
src = pathlib.Path(__file__).resolve().parent
t = (src / 'template.html').read_text(encoding='utf-8')
for key, name in [('/*__CSS__*/', 'style.css'), ('/*__ENGINE__*/', 'engine.js'), ('/*__ACADEMY__*/', 'academy-gen.js'),
                  ('/*__AUDIO__*/', 'audio.js'), ('/*__ACCOUNT__*/', 'account.js'), ('/*__MP__*/', 'mp.js'), ('/*__UI__*/', 'ui.js')]:
    t = t.replace(key, (src / name).read_text(encoding='utf-8'))
(src.parent / 'index.html').write_text(t, encoding='utf-8')
print('已產生 index.html，大小', len(t), '字元')
