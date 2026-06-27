const express = require('express');
const { TelegramClient } = require('telegram');
const { StringSession } = require('telegram/sessions');
const fs = require('fs');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const CONFIG_FILE = 'config.json';

// DEFAULT CONFIG
let config = {
    tokens: [],
    chat_id: '',
    message: '',
    speed: 1
};

// DOSYADAN OKU
if (fs.existsSync(CONFIG_FILE)) {
    try {
        const data = fs.readFileSync(CONFIG_FILE, 'utf8');
        config = JSON.parse(data);
        console.log('✅ Config yüklendi:', config);
    } catch (e) {
        console.log('⚠️ Config okuma hatası, yenisi oluşturuluyor');
        fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
    }
} else {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
    console.log('✅ Yeni config oluşturuldu');
}

// KAYDETME FONKSİYONU
function saveConfig() {
    try {
        fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
        console.log('💾 Config kaydedildi:', config);
        return true;
    } catch (e) {
        console.log('❌ Config kaydetme hatası:', e);
        return false;
    }
}

let running = false;
let sendInterval = null;

const HTML = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Bot Sender</title>
    <style>
        * { margin:0; padding:0; box-sizing:border-box; }
        body { background:#0a0a0a; color:#ccc; font-family:Arial; padding:15px; }
        .container { max-width:750px; margin:auto; background:#141414; padding:20px; border:1px solid #2a2a2a; border-radius:6px; }
        h1 { color:#fff; font-size:20px; text-align:center; margin-bottom:12px; }
        .status { background:#1a1a1a; padding:10px; border-radius:4px; margin:10px 0; display:flex; justify-content:space-between; flex-wrap:wrap; }
        .dot { display:inline-block; width:10px; height:10px; border-radius:50%; margin-right:6px; }
        .green { background:#00cc66; }
        .red { background:#cc2244; }
        .section { border:1px solid #222; padding:12px; margin:8px 0; border-radius:4px; background:#111; }
        .section h3 { color:#66aaff; font-size:13px; margin-bottom:6px; }
        input, textarea { width:100%; padding:8px; background:#0d0d0d; border:1px solid #333; color:#fff; font-size:13px; border-radius:3px; margin-bottom:4px; }
        input:focus, textarea:focus { border-color:#4488ff; outline:none; }
        .btn { padding:7px 16px; border:none; border-radius:3px; font-size:12px; cursor:pointer; font-weight:bold; }
        .btn-blue { background:#0066cc; color:#fff; }
        .btn-green { background:#00995d; color:#fff; }
        .btn-red { background:#cc2244; color:#fff; }
        .btn-yellow { background:#cc8800; color:#fff; }
        .flex { display:flex; gap:5px; flex-wrap:wrap; }
        .flex input { flex:1; margin-bottom:0; }
        .tag { background:#1a1a2a; padding:3px 10px; border-radius:12px; font-size:12px; display:inline-block; margin:2px; }
        .tag .x { color:#ff4466; cursor:pointer; margin-left:4px; font-weight:bold; }
        .log { background:#080808; padding:8px; border-radius:3px; max-height:120px; overflow-y:auto; font-size:11px; border:1px solid #1a1a1a; }
        .log p { margin:2px 0; color:#8899aa; }
        .log .ok { color:#66ddaa; }
        .log .err { color:#ff4466; }
        .log .info { color:#66aaff; }
        .big { font-size:18px; font-weight:bold; }
        .saved { color:#66ddaa; font-size:11px; margin-left:10px; }
    </style>
</head>
<body>
<div class="container">
    <h1>Bot Sender <span id="saveStatus" class="saved">✅ Kaydedildi</span></h1>
    
    <div class="status">
        <div><span class="dot red" id="dot"></span><span id="statusText" class="big">DURAKLATILDI</span></div>
        <div><span id="tokenCount">0</span> bot</div>
    </div>

    <div class="section">
        <h3>Bot Token Ekle</h3>
        <div class="flex">
            <input type="text" id="tokenInput" placeholder="1234567890:ABCdef...">
            <button class="btn btn-blue" onclick="addToken()">Ekle</button>
        </div>
        <div id="tokenList"></div>
        <div class="flex" style="margin-top:6px;">
            <button class="btn btn-yellow" onclick="addManyTokens(100)">+100</button>
            <button class="btn btn-yellow" onclick="addManyTokens(1000)">+1000</button>
        </div>
    </div>

    <div class="section">
        <h3>Hedef Chat ID</h3>
        <input type="text" id="chatInput" placeholder="-1001234567890" onchange="autoSave()" oninput="autoSave()">
    </div>

    <div class="section">
        <h3>Mesaj</h3>
        <textarea id="msgInput" rows="3" placeholder="Mesajiniz" onchange="autoSave()" oninput="autoSave()"></textarea>
    </div>

    <div class="section">
        <h3>Hiz (saniye)</h3>
        <input type="number" id="speedInput" placeholder="1" step="0.1" min="0.1" onchange="autoSave()" oninput="autoSave()">
    </div>

    <div class="section">
        <div class="flex">
            <button class="btn btn-green" onclick="startBot()" style="font-size:16px;padding:12px 30px;">▶ BASLAT - SONSUZ</button>
            <button class="btn btn-red" onclick="stopBot()" style="font-size:16px;padding:12px 30px;">⏹ DURDUR</button>
            <button class="btn btn-yellow" onclick="manualSave()" style="font-size:14px;padding:12px 20px;">💾 KAYDET</button>
        </div>
    </div>

    <div class="section">
        <h3>Canli Log</h3>
        <div class="log" id="log"><p class="ok">Sistem hazir</p></div>
    </div>
</div>

<script>
function addLog(msg,t){
    const l=document.getElementById('log');
    const p=document.createElement('p');
    p.className=t||'info';
    p.textContent='['+new Date().toLocaleTimeString()+'] '+msg;
    l.appendChild(p);
    l.scrollTop=l.scrollHeight;
    if(l.children.length>50)l.removeChild(l.firstChild);
}

function updateStatus(r,c){
    document.getElementById('dot').className='dot '+(r?'green':'red');
    document.getElementById('statusText').textContent=r?'CALISIYOR - SONSUZ':'DURAKLATILDI';
    document.getElementById('tokenCount').textContent=c;
}

function loadData(){
    fetch('/get_data')
    .then(r=>r.json())
    .then(data=>{
        console.log('Gelen data:', data);
        
        const d=document.getElementById('tokenList');
        d.innerHTML='';
        if(data.tokens){
            data.tokens.forEach(t=>{
                const s=document.createElement('span');
                s.className='tag';
                s.innerHTML=t.substring(0,10)+'... <span class="x" onclick="removeToken(\\''+t+'\\')">x</span>';
                d.appendChild(s);
            });
        }
        
        document.getElementById('chatInput').value=data.chat_id||'';
        document.getElementById('msgInput').value=data.message||'';
        document.getElementById('speedInput').value=data.speed||1;
        updateStatus(data.running,data.tokens?data.tokens.length:0);
        
        document.getElementById('saveStatus').textContent='✅ Kaydedildi';
        document.getElementById('saveStatus').style.color='#66ddaa';
    })
    .catch(e=>{
        console.log('Veri yükleme hatası:', e);
    });
}

function autoSave(){
    document.getElementById('saveStatus').textContent='⏳ Kaydediliyor...';
    document.getElementById('saveStatus').style.color='#ffaa44';
    clearTimeout(window.saveTimeout);
    window.saveTimeout = setTimeout(() => {
        manualSave();
    }, 500);
}

function manualSave(){
    const data={
        chat_id:document.getElementById('chatInput').value,
        message:document.getElementById('msgInput').value,
        speed:parseFloat(document.getElementById('speedInput').value)||1
    };
    console.log('Kaydediliyor:', data);
    
    fetch('/save_settings',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify(data)
    })
    .then(r=>r.json())
    .then(d=>{
        if(d.status=='ok'){
            document.getElementById('saveStatus').textContent='✅ Kaydedildi';
            document.getElementById('saveStatus').style.color='#66ddaa';
            addLog('Ayarlar kaydedildi','ok');
        }else{
            document.getElementById('saveStatus').textContent='❌ Hata!';
            document.getElementById('saveStatus').style.color='#ff4466';
            addLog('Kaydetme hatası: '+d.msg,'err');
        }
    })
    .catch(e=>{
        document.getElementById('saveStatus').textContent='❌ Hata!';
        document.getElementById('saveStatus').style.color='#ff4466';
        addLog('Kaydetme hatası: '+e,'err');
    });
}

function addToken(){
    const t=document.getElementById('tokenInput').value;
    if(!t)return;
    fetch('/add_token',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({token:t})
    })
    .then(r=>r.json())
    .then(d=>{
        if(d.status=='ok'){
            addLog('Token eklendi: '+t.substring(0,10)+'...','ok');
            document.getElementById('tokenInput').value='';
            loadData();
        }else{
            addLog('Hata: '+d.msg,'err');
        }
    });
}

function addManyTokens(count){
    fetch('/add_many_tokens',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({count:count})
    })
    .then(r=>r.json())
    .then(d=>{
        if(d.status=='ok'){
            addLog(d.count+' token eklendi','ok');
            loadData();
        }
    });
}

function removeToken(t){
    if(!confirm('Sil?'))return;
    fetch('/remove_token',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({token:t})
    })
    .then(r=>r.json())
    .then(d=>{
        if(d.status=='ok'){
            addLog('Token silindi','ok');
            loadData();
        }
    });
}

function startBot(){
    manualSave();
    fetch('/start',{method:'POST'})
    .then(r=>r.json())
    .then(d=>{
        if(d.status=='started'){
            addLog('>>> BOT BASLATILDI - SONSUZ <<<','ok');
            loadData();
        }else{
            addLog('Hata: '+d.msg,'err');
        }
    });
}

function stopBot(){
    fetch('/stop',{method:'POST'})
    .then(r=>r.json())
    .then(d=>{
        if(d.status=='stopped'){
            addLog('>>> BOT DURDURULDU <<<','err');
            loadData();
        }
    });
}

// 2 saniyede bir veri yenile
loadData();
setInterval(loadData, 3000);
</script>
</body>
</html>
`;

// ============ ROUTES ============
app.get('/', (req, res) => res.send(HTML));

app.get('/get_data', (req, res) => {
    console.log('📤 Data gönderiliyor:', config);
    res.json({ 
        tokens: config.tokens || [],
        running: running,
        chat_id: config.chat_id || '',
        message: config.message || '',
        speed: config.speed || 1
    });
});

app.post('/add_token', (req, res) => {
    const token = req.body.token;
    if (token && !config.tokens.includes(token)) {
        config.tokens.push(token);
        saveConfig();
        res.json({ status: 'ok' });
    } else {
        res.json({ status: 'error', msg: 'Token zaten var' });
    }
});

app.post('/add_many_tokens', (req, res) => {
    const count = parseInt(req.body.count) || 100;
    for (let i = 0; i < count; i++) {
        config.tokens.push('bot_' + Date.now() + '_' + i + '_' + Math.random().toString(36).substring(7));
    }
    saveConfig();
    res.json({ status: 'ok', count: count });
});

app.post('/remove_token', (req, res) => {
    const token = req.body.token;
    config.tokens = config.tokens.filter(t => t !== token);
    saveConfig();
    res.json({ status: 'ok' });
});

app.post('/save_settings', (req, res) => {
    console.log('📥 Kaydetme isteği geldi:', req.body);
    
    config.chat_id = req.body.chat_id || '';
    config.message = req.body.message || '';
    config.speed = parseFloat(req.body.speed) || 1;
    
    const saved = saveConfig();
    
    if (saved) {
        res.json({ status: 'ok' });
    } else {
        res.json({ status: 'error', msg: 'Kaydedilemedi' });
    }
});

app.post('/start', (req, res) => {
    if (running) return res.json({ status: 'error', msg: 'Zaten calisiyor' });
    if (!config.tokens || !config.tokens.length) return res.json({ status: 'error', msg: 'Token ekle' });
    if (!config.chat_id) return res.json({ status: 'error', msg: 'Chat ID gir' });
    if (!config.message) return res.json({ status: 'error', msg: 'Mesaj gir' });
    
    running = true;
    startSending();
    res.json({ status: 'started' });
});

app.post('/stop', (req, res) => {
    running = false;
    if (sendInterval) {
        clearInterval(sendInterval);
        sendInterval = null;
    }
    res.json({ status: 'stopped' });
});

app.get('/ping', (req, res) => {
    res.json({ 
        status: 'alive', 
        time: new Date().toISOString(),
        running: running,
        tokens: config.tokens ? config.tokens.length : 0
    });
});

// ============ BOT GONDERME ============
async function startSending() {
    const apiId = 2040;
    const apiHash = 'b18441a1ff607e10a989891a5462e627';
    const chatId = config.chat_id;
    const message = config.message;
    const speedMs = config.speed * 1000;
    
    let clients = [];
    let clientIndex = 0;
    
    for (const token of config.tokens) {
        try {
            const session = new StringSession('');
            const client = new TelegramClient(session, apiId, apiHash, {
                connectionRetries: 3,
            });
            await client.start({ botAuthToken: token });
            clients.push(client);
            console.log(`✅ Bot ${token.substring(0,10)} baglandi`);
        } catch (e) {
            console.log(`❌ Bot hata: ${e.message}`);
        }
    }
    
    if (!clients.length) {
        console.log('❌ Hic bot baglanamadi');
        running = false;
        return;
    }
    
    console.log(`🚀 ${clients.length} bot ile sonsuz gonderim basladi`);
    console.log(`🎯 Hedef: ${chatId}`);
    console.log(`⏱️ Hiz: ${config.speed} saniye`);
    console.log(`📝 Mesaj: ${message}`);
    
    sendInterval = setInterval(async () => {
        if (!running) {
            clearInterval(sendInterval);
            return;
        }
        
        const client = clients[clientIndex % clients.length];
        clientIndex++;
        
        try {
            await client.sendMessage(chatId, { message: message });
            console.log(`📤 ${new Date().toLocaleTimeString()} -> mesaj gonderildi (${clientIndex})`);
        } catch (e) {
            console.log(`⚠️ Gonderim hatasi: ${e.message}`);
        }
    }, speedMs);
}

// ============ KENDINI PINGLE ============
function startKeepAlive() {
    const port = process.env.PORT || 5000;
    const host = process.env.RENDER_EXTERNAL_HOSTNAME || `localhost:${port}`;
    const url = `https://${host}/ping`;
    
    console.log(`🔄 Keep-alive baslatildi: ${url}`);
    
    setInterval(() => {
        fetch(url)
            .then(r => r.json())
            .then(data => {
                console.log(`🏓 ${new Date().toLocaleTimeString()} PING OK - Running: ${data.running}, Tokens: ${data.tokens}`);
            })
            .catch(e => {
                console.log(`⚠️ ${new Date().toLocaleTimeString()} PING ERROR: ${e.message}`);
                fetch(`http://localhost:${port}/ping`).catch(() => {});
            });
    }, 25000);
}

// ============ SERVER ============
const port = process.env.PORT || 5000;
app.listen(port, () => {
    console.log(`✅ Server ${port} portunda calisiyor`);
    console.log(`🔗 Render URL: https://${process.env.RENDER_EXTERNAL_HOSTNAME || 'localhost'}`);
    console.log('🔄 Sonsuz donguye hazir');
    
    setTimeout(startKeepAlive, 5000);
});