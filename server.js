const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;
const DB_FILE = path.join(__dirname, 'database.json');

// 初始化本地 JSON 資料庫（自動儲存帳號與所有人的測量紀錄）
if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify({ users: [], records: [] }, null, 2));
}

function readDB() {
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}

function writeDB(data) {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

app.use(express.urlencoded({ extended: true }));
app.use(session({
    secret: 'node_bmi_secret_key_2026',
    resave: false,
    saveUninitialized: false
}));

// 網頁 HTML 模板渲染函式
function renderPage({
    mode = 'login',
    username = null,
    error = '',
    success = '',
    result = null,
    form = { gender: 'male', age: '', height: '', weight: '', activity: '1.375' },
    history = []
}) {
    const revHistory = [...history].reverse();
    const chartLabels = JSON.stringify(revHistory.map(r => r.createdAt));
    const chartWeights = JSON.stringify(revHistory.map(r => r.weight));
    const chartBmis = JSON.stringify(revHistory.map(r => r.bmi));
    const activeColor = result ? result.color : '#0d9488';
    const activeStatus = result ? result.status : '';

    return `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Node.js 全方位健康與 BMI 管理系統</title>
    <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
    <style>
        body {
            font-family: "Microsoft JhengHei", sans-serif;
            background-color: #f1f5f9;
            display: flex;
            justify-content: center;
            align-items: flex-start;
            min-height: 100vh;
            margin: 24px 0;
            color: #1e293b;
        }
        .card {
            background: white;
            padding: 32px;
            border-radius: 16px;
            box-shadow: 0 10px 25px rgba(0,0,0,0.06);
            width: 100%;
            max-width: 640px;
        }
        .header-bar {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 18px;
            padding-bottom: 12px;
            border-bottom: 1px solid #e2e8f0;
        }
        .user-tag { font-size: 15px; color: #0f766e; font-weight: bold; }
        .logout-btn {
            font-size: 13px; color: #ef4444; text-decoration: none;
            border: 1px solid #fecaca; padding: 4px 12px; border-radius: 6px;
        }
        .logout-btn:hover { background-color: #fef2f2; }
        h2 { margin-top: 0; text-align: center; color: #0f172a; }
        .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
        .form-group { margin-bottom: 14px; }
        label { display: block; margin-bottom: 6px; color: #475569; font-weight: bold; font-size: 14px; }
        input, select {
            width: 100%; padding: 10px 12px; border: 1px solid #cbd5e1;
            border-radius: 8px; font-size: 15px; box-sizing: border-box; background: white;
        }
        button {
            width: 100%; padding: 12px; background-color: #0d9488; color: white;
            border: none; border-radius: 8px; font-size: 16px; font-weight: bold;
            cursor: pointer; margin-top: 6px;
        }
        button:hover { background-color: #0f766e; }
        .switch-link { text-align: center; margin-top: 16px; font-size: 14px; color: #64748b; }
        .switch-link a { color: #0d9488; font-weight: bold; text-decoration: none; }
        .msg-error {
            background-color: #fef2f2; color: #dc2626; padding: 10px;
            border-radius: 8px; text-align: center; margin-bottom: 16px; font-size: 14px; font-weight: bold;
        }
        .msg-success {
            background-color: #f0fdf4; color: #16a34a; padding: 10px;
            border-radius: 8px; text-align: center; margin-bottom: 16px; font-size: 14px; font-weight: bold;
        }
        .result-panel {
            margin-top: 24px; padding: 20px; border-radius: 12px;
            background-color: #f8fafc; border: 2px solid ${activeColor};
        }
        .bmi-header { text-align: center; margin-bottom: 16px; }
        .bmi-val { font-size: 38px; font-weight: bold; color: ${activeColor}; margin: 4px 0; }
        .status-badge {
            display: inline-block; padding: 4px 16px; border-radius: 20px;
            color: white; background-color: ${activeColor}; font-weight: bold; font-size: 14px;
        }
        .metrics-grid {
            display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px;
            margin: 16px 0; text-align: center;
        }
        .metric-card {
            background: white; padding: 12px 8px; border-radius: 10px;
            border: 1px solid #e2e8f0;
        }
        .metric-title { font-size: 12px; color: #64748b; margin-bottom: 4px; }
        .metric-num { font-size: 18px; font-weight: bold; color: #0f172a; }
        .metric-unit { font-size: 12px; color: #64748b; }
        .advice-box {
            margin-top: 14px; padding-top: 14px; border-top: 1px dashed #cbd5e1;
            font-size: 14px; line-height: 1.65; color: #334155;
        }
        .ideal-weight {
            background-color: #e2e8f0; padding: 7px 10px; border-radius: 6px;
            font-weight: bold; color: #1e293b; margin-bottom: 10px; text-align: center;
        }
        .section-box { margin-top: 28px; border-top: 1px solid #e2e8f0; padding-top: 20px; }
        .section-title { font-size: 15px; font-weight: bold; color: #334155; margin-bottom: 12px; text-align: center; }
        table { width: 100%; border-collapse: collapse; font-size: 13px; }
        th, td { padding: 9px 8px; text-align: left; border-bottom: 1px solid #e2e8f0; }
        th { background-color: #f1f5f9; color: #334155; font-weight: bold; }
        .del-btn { color: #94a3b8; text-decoration: none; font-weight: bold; }
        .del-btn:hover { color: #ef4444; }
        .dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 6px; }
        .active-row { background-color: #f0fdfa; font-weight: bold; color: #0f172a; }
    </style>
</head>
<body>
    <div class="card">
        ${!username ? `
            <h2>${mode === 'register' ? '註冊健康管理帳號' : '登入健康管理系統'}</h2>
            ${error ? `<div class="msg-error">${error}</div>` : ''}
            ${success ? `<div class="msg-success">${success}</div>` : ''}

            <form method="POST" action="${mode === 'register' ? '/register' : '/login'}">
                <div class="form-group">
                    <label>帳號名稱</label>
                    <input type="text" name="username" placeholder="請輸入帳號" required>
                </div>
                <div class="form-group">
                    <label>密碼</label>
                    <input type="password" name="password" placeholder="請輸入密碼" required>
                </div>
                <button type="submit">${mode === 'register' ? '立即註冊' : '登入'}</button>
            </form>

            <div class="switch-link">
                ${mode === 'register'
                    ? '已經有帳號了？<a href="/login">返回登入</a>'
                    : '還沒有帳號？<a href="/register">免費創建帳號</a>'}
            </div>
        ` : `
            <div class="header-bar">
                <span class="user-tag">👤 會員：${username}</span>
                <a href="/logout" class="logout-btn">登出</a>
            </div>

            <h2>全方位健康與 BMI 評估</h2>
            ${error ? `<div class="msg-error">${error}</div>` : ''}

            <form method="POST" action="/">
                <div class="grid-2">
                    <div class="form-group">
                        <label for="gender">生理性別</label>
                        <select id="gender" name="gender">
                            <option value="male" ${form.gender === 'male' ? 'selected' : ''}>男性</option>
                            <option value="female" ${form.gender === 'female' ? 'selected' : ''}>女性</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label for="age">年齡 (歲)</label>
                        <input type="number" id="age" name="age" placeholder="例如：25" value="${form.age}" required>
                    </div>
                </div>

                <div class="grid-2">
                    <div class="form-group">
                        <label for="height">身高 (cm)</label>
                        <input type="number" step="0.1" id="height" name="height" placeholder="例如：170" value="${form.height}" required>
                    </div>
                    <div class="form-group">
                        <label for="weight">體重 (kg)</label>
                        <input type="number" step="0.1" id="weight" name="weight" placeholder="例如：65" value="${form.weight}" required>
                    </div>
                </div>

                <div class="form-group">
                    <label for="activity">日常活動量</label>
                    <select id="activity" name="activity">
                        <option value="1.2" ${form.activity === '1.2' ? 'selected' : ''}>久坐少動（辦公室工作、幾乎不運動）</option>
                        <option value="1.375" ${form.activity === '1.375' ? 'selected' : ''}>輕度活動（每週運動 1～3 天）</option>
                        <option value="1.55" ${form.activity === '1.55' ? 'selected' : ''}>中度活動（每週運動 3～5 天）</option>
                        <option value="1.725" ${form.activity === '1.725' ? 'selected' : ''}>高度活動（每週運動 6～7 天）</option>
                        <option value="1.9" ${form.activity === '1.9' ? 'selected' : ''}>極高度活動（體力勞動者或每日高強度訓練）</option>
                    </select>
                </div>

                <button type="submit">計算各項指標並儲存</button>
            </form>

            ${result ? `
                <div class="result-panel">
                    <div class="bmi-header">
                        <div style="color: #64748b; font-size: 13px;">本次 BMI 指數</div>
                        <div class="bmi-val">${result.bmi}</div>
                        <div class="status-badge">${result.status}</div>
                    </div>

                    <div class="metrics-grid">
                        <div class="metric-card">
                            <div class="metric-title">基礎代謝 (BMR)</div>
                            <div class="metric-num">${result.bmr} <span class="metric-unit">kcal</span></div>
                        </div>
                        <div class="metric-card">
                            <div class="metric-title">每日總消耗 (TDEE)</div>
                            <div class="metric-num">${result.tdee} <span class="metric-unit">kcal</span></div>
                        </div>
                        <div class="metric-card">
                            <div class="metric-title">建議每日飲水</div>
                            <div class="metric-num">${result.water} <span class="metric-unit">ml</span></div>
                        </div>
                    </div>

                    <div class="advice-box">
                        <div class="ideal-weight">
                            理想體重範圍：${result.minW} ~ ${result.maxW} kg ｜ 減脂建議攝取：${result.tdee - 300} kcal/天
                        </div>
                        <div><strong>💡 個人化建議：</strong>${result.advice}</div>
                    </div>
                </div>
            ` : ''}

            ${history.length > 0 ? `
                <div class="section-box">
                    <div class="section-title">📈 體重與 BMI 變化趨勢圖</div>
                    <canvas id="trendChart" height="140"></canvas>
                </div>

                <div class="section-box">
                    <div class="section-title">📋 歷史健康紀錄（最近 10 筆）</div>
                    <table>
                        <thead>
                            <tr>
                                <th>時間</th>
                                <th>身高/體重</th>
                                <th>BMI (狀態)</th>
                                <th>BMR / TDEE</th>
                                <th>飲水</th>
                                <th>操作</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${history.map(r => `
                                <tr>
                                    <td>${r.createdAt}</td>
                                    <td>${r.height}cm / ${r.weight}kg</td>
                                    <td><strong>${r.bmi}</strong> (${r.status})</td>
                                    <td>${r.bmr} / ${r.tdee}</td>
                                    <td>${r.water}ml</td>
                                    <td><a href="/delete/${r.id}" class="del-btn" title="刪除此筆紀錄">✕</a></td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>

                <script>
                    const ctx = document.getElementById('trendChart').getContext('2d');
                    new Chart(ctx, {
                        type: 'line',
                        data: {
                            labels: ${chartLabels},
                            datasets: [
                                {
                                    label: '體重 (kg)',
                                    data: ${chartWeights},
                                    borderColor: '#0d9488',
                                    backgroundColor: 'rgba(13, 148, 136, 0.1)',
                                    tension: 0.3,
                                    yAxisID: 'y'
                                },
                                {
                                    label: 'BMI',
                                    data: ${chartBmis},
                                    borderColor: '#f59e0b',
                                    backgroundColor: 'rgba(245, 158, 11, 0.1)',
                                    tension: 0.3,
                                    yAxisID: 'y1'
                                }
                            ]
                        },
                        options: {
                            responsive: true,
                            scales: {
                                y: { type: 'linear', display: true, position: 'left', title: { display: true, text: '體重 (kg)' } },
                                y1: { type: 'linear', display: true, position: 'right', grid: { drawOnChartArea: false }, title: { display: true, text: 'BMI' } }
                            }
                        }
                    });
                </script>
            ` : ''}

            <div class="section-box">
                <div class="section-title">衛福部成人體位標準對照表</div>
                <table>
                    <thead>
                        <tr>
                            <th>體位分級</th>
                            <th>BMI 範圍 (kg/m²)</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr class="${activeStatus === '體重過輕' ? 'active-row' : ''}">
                            <td><span class="dot" style="background:#3b82f6;"></span>體重過輕</td>
                            <td>BMI &lt; 18.5</td>
                        </tr>
                        <tr class="${activeStatus === '體重正常' ? 'active-row' : ''}">
                            <td><span class="dot" style="background:#10b981;"></span>體重正常</td>
                            <td>18.5 &le; BMI &lt; 24</td>
                        </tr>
                        <tr class="${activeStatus === '過重' ? 'active-row' : ''}">
                            <td><span class="dot" style="background:#f59e0b;"></span>過重</td>
                            <td>24 &le; BMI &lt; 27</td>
                        </tr>
                        <tr class="${activeStatus === '輕度肥胖' ? 'active-row' : ''}">
                            <td><span class="dot" style="background:#f97316;"></span>輕度肥胖</td>
                            <td>27 &le; BMI &lt; 30</td>
                        </tr>
                        <tr class="${activeStatus === '中度肥胖' ? 'active-row' : ''}">
                            <td><span class="dot" style="background:#ef4444;"></span>中度肥胖</td>
                            <td>30 &le; BMI &lt; 35</td>
                        </tr>
                        <tr class="${activeStatus === '重度肥胖' ? 'active-row' : ''}">
                            <td><span class="dot" style="background:#b91c1c;"></span>重度肥胖</td>
                            <td>BMI &ge; 35</td>
                        </tr>
                    </tbody>
                </table>
            </div>
        `}
    </div>
</body>
</html>`;
}

// 註冊路由
app.get('/register', (req, res) => {
    res.send(renderPage({ mode: 'register' }));
});

app.post('/register', (req, res) => {
    const username = (req.body.username || '').trim();
    const password = (req.body.password || '').trim();

    if (username.length < 2 || password.length < 4) {
        return res.send(renderPage({ mode: 'register', error: '帳號至少 2 個字、密碼至少 4 個字！' }));
    }

    const db = readDB();
    if (db.users.some(u => u.username === username)) {
        return res.send(renderPage({ mode: 'register', error: '此帳號名稱已被註冊，請換一個！' }));
    }

    const hashedPassword = bcrypt.hashSync(password, 10);
    db.users.push({ id: Date.now(), username, password: hashedPassword });
    writeDB(db);

    res.send(renderPage({ mode: 'login', success: '帳號創建成功！請直接登入。' }));
});

// 登入路由
app.get('/login', (req, res) => {
    res.send(renderPage({ mode: 'login' }));
});

app.post('/login', (req, res) => {
    const username = (req.body.username || '').trim();
    const password = (req.body.password || '').trim();
    const db = readDB();
    const user = db.users.find(u => u.username === username);

    if (user && bcrypt.compareSync(password, user.password)) {
        req.session.userId = user.id;
        req.session.username = user.username;
        return res.redirect('/');
    }
    res.send(renderPage({ mode: 'login', error: '帳號或密碼錯誤！' }));
});

// 登出路由
app.get('/logout', (req, res) => {
    req.session.destroy(() => {
        res.redirect('/login');
    });
});

// 刪除單筆紀錄路由
app.get('/delete/:id', (req, res) => {
    if (!req.session.userId) return res.redirect('/login');
    const recordId = Number(req.params.id);
    const db = readDB();
    db.records = db.records.filter(r => !(r.id === recordId && r.userId === req.session.userId));
    writeDB(db);
    res.redirect('/');
});

// 主畫面路由
app.get('/', (req, res) => {
    if (!req.session.userId) return res.redirect('/login');
    const db = readDB();
    const history = db.records
        .filter(r => r.userId === req.session.userId)
        .slice(-10)
        .reverse();

    res.send(renderPage({ username: req.session.username, history }));
});

app.post('/', (req, res) => {
    if (!req.session.userId) return res.redirect('/login');

    const { gender = 'male', age, height, weight, activity = '1.375' } = req.body;
    const ageNum = parseInt(age, 10);
    const hNum = parseFloat(height);
    const wNum = parseFloat(weight);
    const actNum = parseFloat(activity);
    const db = readDB();

    const getUserHistory = () => db.records
        .filter(r => r.userId === req.session.userId)
        .slice(-10)
        .reverse();

    if (isNaN(ageNum) || isNaN(hNum) || isNaN(wNum) || ageNum <= 0 || hNum <= 0 || wNum <= 0) {
        return res.send(renderPage({
            username: req.session.username,
            error: '年齡、身高與體重必須大於 0！',
            form: { gender, age, height, weight, activity },
            history: getUserHistory()
        }));
    }

    const hMeter = hNum / 100;
    // 沿用你最初截圖的無條件捨去至小數點第一位邏輯
    const bmi = Math.floor((wNum / (hMeter * hMeter)) * 10) / 10;
    const minW = Math.round(18.5 * hMeter * hMeter * 10) / 10;
    const maxW = Math.round(24.0 * hMeter * hMeter * 10) / 10;

    // Mifflin-St Jeor 基礎代謝率公式
    const bmr = gender === 'male'
        ? Math.round(10 * wNum + 6.25 * hNum - 5 * ageNum + 5)
        : Math.round(10 * wNum + 6.25 * hNum - 5 * ageNum - 161);

    const tdee = Math.round(bmr * actNum);
    const water = Math.round(wNum * 33);

    let status = '';
    let color = '#0d9488';
    let advice = '';

    if (bmi < 18.5) {
        status = '體重過輕';
        color = '#3b82f6';
        const diff = Math.round((minW - wNum) * 10) / 10;
        advice = `距離正常體位還差約 ${diff} 公斤。建議每日熱量攝取提高至約 ${tdee + 300} 大卡（增肌目標），多補充優質蛋白質與複合碳水化合物，並搭配阻力訓練。`;
    } else if (bmi < 24) {
        status = '體重正常';
        color = '#10b981';
        advice = `體態標準！維持目前每日約 ${tdee} 大卡的均衡飲食，並保持每週 150 分鐘以上中等強度運動即可維持良好體態。`;
    } else if (bmi < 27) {
        status = '過重';
        color = '#f59e0b';
        const diff = Math.round((wNum - maxW) * 10) / 10;
        advice = `超出理想體重上限約 ${diff} 公斤。建議將每日熱量控制在 ${tdee - 300} 大卡左右，避免低於基礎代謝（${bmr} 大卡），並減少含糖飲料與油炸物。`;
    } else if (bmi < 30) {
        status = '輕度肥胖';
        color = '#f97316';
        const diff = Math.round((wNum - maxW) * 10) / 10;
        advice = `超出理想體重上限約 ${diff} 公斤。建議每日攝取約 ${tdee - 400} 大卡，採「211 餐盤」比例（2份蔬菜、1份蛋白質、1份全穀類），搭配規律有氧運動。`;
    } else if (bmi < 35) {
        status = '中度肥胖';
        color = '#ef4444';
        const diff = Math.round((wNum - maxW) * 10) / 10;
        advice = `超出理想體重上限約 ${diff} 公斤，代謝風險較高。建議優先選擇游泳、快走或飛輪等低關節衝擊運動，並控制精緻澱粉攝取。`;
    } else {
        status = '重度肥胖';
        color = '#b91c1c';
        const diff = Math.round((wNum - maxW) * 10) / 10;
        advice = `超出理想體重上限約 ${diff} 公斤。建議諮詢專業醫師或營養師制定漸進式減重計畫，避免過度節食導致肌肉流失。`;
    }

    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const createdAt = `${pad(now.getMonth() + 1)}/${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;

    db.records.push({
        id: Date.now(),
        userId: req.session.userId,
        gender,
        age: ageNum,
        height: hNum,
        weight: wNum,
        activity: actNum,
        bmi,
        bmr,
        tdee,
        water,
        status,
        createdAt
    });
    writeDB(db);

    res.send(renderPage({
        username: req.session.username,
        result: { bmi, status, color, bmr, tdee, water, minW, maxW, advice },
        form: { gender, age, height, weight, activity },
        history: getUserHistory()
    }));
});

app.listen(PORT, () => {
    console.log(`✅ Node.js 伺服器已啟動：請用瀏覽器開啟 http://localhost:${PORT}`);
});