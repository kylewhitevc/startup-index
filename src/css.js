export const CSS = `
:root{
  --paper:#f8f4ea;--ink:#15140f;--ink-2:#3a3630;--muted:#6d6656;--faint:#8b8371;
  --rule:#d5cdb9;--rule-2:#e6dfcd;--wash:#f1ebdb;--accent:#78280f;
  --serif:"Iowan Old Style","Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif;
  --sans:ui-sans-serif,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
  --mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--paper);color:var(--ink);font:17px/1.62 var(--serif);text-rendering:optimizeLegibility}
a{color:var(--ink);text-decoration:none;border-bottom:1px solid var(--rule);padding-bottom:1px}
a:hover{color:var(--accent);border-bottom-color:var(--accent)}
header.masthead{display:flex;align-items:flex-end;justify-content:space-between;gap:24px;max-width:960px;margin:0 auto;padding:26px 28px 12px;border-bottom:1px solid var(--ink)}
.wordmark{font:400 21px/1 var(--serif);letter-spacing:.01em;border:0;display:flex;align-items:baseline;gap:9px}
.wordmark em{font:600 10px/1 var(--sans);letter-spacing:.19em;text-transform:uppercase;color:var(--muted);font-style:normal}
nav.top{display:flex;gap:19px;font:600 10px/1 var(--sans);letter-spacing:.16em;text-transform:uppercase}
nav.top a{border:0;color:var(--ink-2)}
nav.top a[aria-current]{color:var(--accent)}
.dateline{display:flex;gap:26px;flex-wrap:wrap;max-width:960px;margin:0 auto;padding:9px 28px;border-bottom:1px solid var(--rule);font:600 9.5px/1 var(--sans);letter-spacing:.17em;text-transform:uppercase;color:var(--muted)}
.dateline .stamp{margin-left:auto;color:var(--accent)}
main{max-width:960px;margin:0 auto;padding:0 28px 40px}
h1.headline{font:400 42px/1.1 var(--serif);letter-spacing:-.017em;margin:38px 0 14px;max-width:27ch}
.standfirst{font-size:18.5px;line-height:1.55;color:var(--ink-2);max-width:62ch;margin:0 0 30px}
.standfirst em{color:var(--muted)}
.notice{border-top:1px solid var(--rule);border-bottom:1px solid var(--rule);padding:10px 0;margin:0 0 26px;font:11.5px/1.5 var(--sans);letter-spacing:.03em;color:var(--muted)}
.notice b{color:var(--accent);letter-spacing:.08em;text-transform:uppercase;font-size:9.5px;margin-right:7px}
dl.figures{display:flex;flex-wrap:wrap;gap:0;margin:0 0 34px;border-top:1px solid var(--ink);border-bottom:1px solid var(--rule)}
dl.figures>div{flex:1 1 130px;padding:14px 18px 13px;border-right:1px solid var(--rule-2)}
dl.figures>div:last-child{border-right:0}
dl.figures dt{font:600 9px/1 var(--sans);letter-spacing:.18em;text-transform:uppercase;color:var(--muted);margin-bottom:7px}
dl.figures dd{margin:0;font:400 27px/1 var(--serif);font-variant-numeric:tabular-nums;letter-spacing:-.01em}
table{width:100%;border-collapse:collapse;margin:6px 0 10px;font:13.5px/1.45 var(--sans);font-variant-numeric:tabular-nums}
thead th{font:600 9px/1 var(--sans);letter-spacing:.16em;text-transform:uppercase;color:var(--muted);text-align:left;padding:0 10px 8px 0;border-bottom:1px solid var(--ink);vertical-align:bottom}
tbody td{padding:10px 10px 10px 0;border-bottom:1px solid var(--rule-2);vertical-align:baseline;color:var(--ink-2)}
tbody tr:last-child td{border-bottom:1px solid var(--rule)}
tbody tr:hover td{background:var(--wash)}
td.name,th.name{font:400 15.5px/1.4 var(--serif);color:var(--ink)}
td.name a{border:0}
.tick{font:600 9px/1 var(--sans);letter-spacing:.14em;text-transform:uppercase;color:var(--faint);margin-left:7px}
.num{text-align:right;font-variant-numeric:tabular-nums}
th.num{text-align:right;padding-right:20px}
td.num{padding-right:20px!important}
thead th:last-child,tbody td:last-child{padding-right:0!important}
.score{font:400 17px/1 var(--serif);color:var(--ink)}
.grade{font:600 10px/1 var(--sans);letter-spacing:.14em;color:var(--muted);text-transform:uppercase}
.up{color:var(--accent)}
.down{color:var(--faint)}
.legend{font:11px/1.6 var(--sans);color:var(--muted);letter-spacing:.01em;margin:12px 0 0;max-width:66ch}
h2{font:400 23px/1.25 var(--serif);letter-spacing:-.01em;margin:44px 0 12px;padding-bottom:9px;border-bottom:1px solid var(--rule)}
h3{font:600 11px/1.4 var(--sans);letter-spacing:.13em;text-transform:uppercase;color:var(--ink-2);margin:28px 0 8px}
p{margin:0 0 13px;color:var(--ink-2)}
p.note{font:12.5px/1.6 var(--sans);color:var(--muted);border-left:2px solid var(--rule);padding:2px 0 2px 12px;margin:14px 0}
ul{padding-left:19px;margin:0 0 14px}
li{margin:5px 0;color:var(--ink-2)}
li::marker{color:var(--faint)}
code{font:12.5px/1.5 var(--mono);background:var(--wash);padding:1.5px 4px;border-radius:2px;color:var(--ink)}
article.note-head{border-bottom:1px solid var(--rule);padding-bottom:18px;margin:36px 0 24px}
.kicker{font:600 9.5px/1 var(--sans);letter-spacing:.2em;text-transform:uppercase;color:var(--accent);margin:0 0 12px}
.note-head h1{font:400 38px/1.08 var(--serif);letter-spacing:-.018em;margin:0 0 10px}
.byline{font:11.5px/1.5 var(--sans);color:var(--muted);letter-spacing:.02em;margin:0}
.byline span+span:before{content:"·";margin:0 7px;color:var(--rule)}
.split{display:grid;grid-template-columns:172px 1fr;gap:38px;align-items:start}
.rail{border-top:1px solid var(--ink);padding-top:12px;position:sticky;top:18px}
.rail .big{font:400 44px/1 var(--serif);font-variant-numeric:tabular-nums;letter-spacing:-.02em;display:block}
.rail .of{font:11px/1.4 var(--sans);color:var(--muted);letter-spacing:.03em;display:block;margin:6px 0 16px}
.rail dl{margin:0;border-top:1px solid var(--rule)}
.rail dt{font:600 8.5px/1 var(--sans);letter-spacing:.17em;text-transform:uppercase;color:var(--muted);padding:9px 0 4px}
.rail dd{margin:0 0 9px;font:12.5px/1.4 var(--sans);color:var(--ink-2);font-variant-numeric:tabular-nums}
.prose{min-width:0}
.prose h2{margin-top:34px}
.prose h1{font:400 30px/1.15 var(--serif);margin:0 0 12px}
footer.colophon{max-width:960px;margin:64px auto 0;padding:22px 28px 60px;border-top:1px solid var(--ink);font:11.5px/1.7 var(--sans);color:var(--muted)}
footer.colophon p{margin:0 0 8px;color:var(--muted)}
footer.colophon strong{color:var(--ink);font-weight:600}
footer.colophon .footnote{color:var(--faint);font-size:11px;margin-top:14px}
footer.colophon code{font-size:11px;background:transparent;padding:0}
@media (max-width:720px){
  h1.headline{font-size:31px}
  .split{grid-template-columns:1fr;gap:22px}
  .rail{position:static;display:flex;gap:26px;flex-wrap:wrap}
  .rail .big{font-size:34px}
  dl.figures>div{flex:1 1 45%}
  nav.top{gap:13px;font-size:9px}
  table{font-size:12px}
  thead th:nth-child(2),tbody td:nth-child(2){display:none}
}
@media print{
  body{background:#fff;font-size:10.5pt}
  header.masthead{border-bottom:1px solid #000;padding-top:0}
  nav.top,.dateline .stamp,footer.colophon .footnote{display:none}
  h1.headline{font-size:24pt;margin-top:18pt}
  a{color:#000;border:0}
  thead{display:table-header-group}
  tr{page-break-inside:avoid}
  h2{page-break-after:avoid}
}
`;
