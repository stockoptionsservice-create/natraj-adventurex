NATRAJ ADVENTURE — Telegram Mini App Starter
============================================

महत्वपूर्ण:
- यह शुरुआती चलने योग्य गेम प्रोजेक्ट है, पूर्ण commercial game नहीं।
- इसमें अभी NTC token का कोई connection नहीं है। केवल in-game points मिलते हैं।
- गेम को Telegram में चलाने के लिए इसे HTTPS hosting पर deploy करना होगा।
- Bot token को कभी public code, HTML, GitHub या chat में न डालें।
- आपने पहले जो token चैट में भेजा था, उसे BotFather में /revoke करके नया token लें।

इस पैकेज में:
- Telegram Mini App का frontend: public/index.html
- Node.js backend: server.js
- Player data: players.json (पहली बार अपने आप बनेगी)
- Mine button: हर सफल tap पर +10 points, 10 सेकंड cooldown
- Daily reward: 24 घंटे में +100 points
- Leaderboard: top 20
- 500 levels: 180 दिनों के समय के अनुसार level cap

Deploy करने के लिए:
1. इस ZIP को अपने hosting provider पर upload करें या project files वहाँ रखें।
2. Node.js 18 या नया version चुनें।
3. Install command: npm install
4. Start command: npm start
5. Hosting की Environment Variables में BOT_TOKEN नाम से नया BotFather token रखें।
   Token को इस README या public/index.html में न लिखें।
6. HTTPS URL मिलने के बाद BotFather में /setmenubutton से Mini App URL सेट करें
   (या /mybots > Bot Settings > Menu Button में Web App URL सेट करें)।
7. BotFather में Mini App का URL वही HTTPS URL रखें जो hosting ने दिया है।

स्थानीय परीक्षण:
- Node.js 18+ install करें
- npm install
- BOT_TOKEN environment variable set करें
- npm start
- Browser में http://localhost:3000 खोलने पर Telegram auth नहीं होगा।
  असली player API Telegram Mini App के अंदर verified initData के साथ काम करता है।

Security/production notes:
- players.json साधारण local JSON storage है; production में managed database,
  backups, rate limiting, monitoring और admin tools लगाएँ।
- एक ही server instance पर file storage demo के लिए है; scalable hosting के लिए
  database आवश्यक है।
- 180-day pacing अभी simple time-gated prototype है, balanced 500-level economy,
  quests, boss fights, teams और anti-cheat अभी आगे develop करने होंगे।
- Game points cash या NTC tokens नहीं हैं। कोई token payout promise नहीं है।
