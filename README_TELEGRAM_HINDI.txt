NATRAJ ADVENTURE — TELEGRAM MINI APP
=====================================

यह Telegram पर चलने वाला गेम starter package है। इसमें NTC/crypto/wallet नहीं है।
गेम में केवल in-game points हैं; इनका cash value या token payout नहीं है।

इस ZIP में:
- server.js — Telegram verification और game API
- public/index.html — गेम स्क्रीन
- package.json — Node.js dependencies
- render.yaml — Render पर deploy करने की blueprint
- players.json — पहली बार अपने आप बनेगी

TELEGRAM पर LIVE करने के लिए

1) इस ZIP को extract करें।
2) Project को अपने GitHub repository में upload करें।
3) Render.com पर login करके New > Blueprint चुनें और GitHub repository connect करें।
4) Render में BOT_TOKEN नाम का environment variable भरें।
   इसमें BotFather का bot token डालें। इसे किसी को न भेजें और code/HTML में न लिखें।
5) Deploy पूरा होने पर Render आपको HTTPS URL देगा।
6) Telegram में @BotFather खोलें और /setmenubutton चलाएँ।
7) अपना bot चुनें, फिर button title (जैसे Play Game) और Render का HTTPS URL दें।
8) Telegram में अपने bot को खोलकर Play Game दबाएँ।

ध्यान दें:
- Telegram में ZIP या JavaScript code सीधे डालकर Mini App live नहीं होता।
  पहले HTTPS hosting चाहिए, फिर उसका URL BotFather में set होता है।
- अगर BotFather में Menu Button पहले से set है, तो केवल URL को अपने नए HTTPS URL से update करें।
- इस starter का players.json storage demo/MVP के लिए है। Render की सामान्य free service पर local files
  restart/redeploy के बाद सुरक्षित रहने की गारंटी नहीं है। स्थायी player records के लिए persistent
  database/storage जोड़ना होगा।
- Production launch से पहले rate limiting, database, backups और abuse protection बेहतर करना चाहिए।
- Bot token कभी chat, GitHub या public files में share न करें।
