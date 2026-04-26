const CATEGORIES = {
    semiconductor: {
        label: '반도체',
        query: '반도체 OR 삼성전자 OR 하이닉스 OR HBM OR 파운드리',
        accent: '#38bdf8'
    },
    bio: {
        label: '바이오',
        query: '바이오 OR 셀트리온 OR 삼성바이오 OR 임상 OR 신약 OR FDA',
        accent: '#2dd4bf'
    },
    power: {
        label: '에너지/전력',
        query: '전력 OR 변압기 OR 한전 OR 전력망 OR ESS OR 송배전',
        accent: '#fbbf24'
    },
    shipbuilding: {
        label: '조선/해양',
        query: '조선 OR 수주 OR LNG선 OR 현대중공업 OR 한화오션 OR 조선소',
        accent: '#818cf8'
    }
};

const PROXY_URL = 'https://api.rss2json.com/v1/api.json?rss_url=';

let currentCategory = 'semiconductor';
let geminiApiKey = localStorage.getItem('gemini_api_key_industry') || '';
let activeModel = '';

document.addEventListener('DOMContentLoaded', () => {
    initSettings();
    initNav();
    if (geminiApiKey) findBestModel();
    fetchIndustryNews(); // 시작 시 첫 카테고리 로드
});

async function findBestModel() {
    try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${geminiApiKey}`);
        const data = await response.json();
        const models = data.models || [];
        const best = models.find(m => m.supportedGenerationMethods.includes('generateContent') && (m.name.includes('flash') || m.name.includes('pro')));
        if (best) activeModel = best.name;
    } catch (e) {
        console.error('Model discovery failed');
    }
}

function initNav() {
    const navItems = document.querySelectorAll('.nav-item');
    navItems.forEach(item => {
        item.addEventListener('click', () => {
            navItems.forEach(i => i.classList.remove('active'));
            item.classList.add('active');
            currentCategory = item.dataset.category;
            fetchIndustryNews();
        });
    });
}

function initSettings() {
    const modal = document.getElementById('settingsModal');
    const settingsBtn = document.getElementById('settingsBtn');
    const closeBtn = document.getElementById('closeModal');
    const saveBtn = document.getElementById('saveApiKey');
    const apiInput = document.getElementById('apiKeyInput');

    if (geminiApiKey) apiInput.value = geminiApiKey;

    settingsBtn.onclick = () => modal.style.display = 'flex';
    closeBtn.onclick = () => modal.style.display = 'none';
    saveBtn.onclick = () => {
        geminiApiKey = apiInput.value.trim();
        localStorage.setItem('gemini_api_key_industry', geminiApiKey);
        modal.style.display = 'none';
        location.reload();
    };
}

// Google 뉴스 RSS 검색 엔진 사용
async function fetchIndustryNews() {
    const loader = document.getElementById('loader');
    const grid = document.getElementById('newsGrid');
    const catInfo = CATEGORIES[currentCategory];
    
    loader.style.display = 'block';
    grid.innerHTML = '';
    
    try {
        const googleNewsUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(catInfo.query)}&hl=ko&gl=KR&ceid=KR:ko`;
        const response = await fetch(PROXY_URL + encodeURIComponent(googleNewsUrl));
        const data = await response.json();
        
        if (data.status === 'ok' && data.items.length > 0) {
            const newsItems = data.items.slice(0, 15).map(item => ({
                ...item,
                sourceName: extractSource(item.author || item.link),
                id: Math.random().toString(36).substr(2, 9)
            }));
            
            grid.innerHTML = newsItems.map(news => createReportCard(news, catInfo)).join('');
            
            if (geminiApiKey) {
                setTimeout(() => {
                    newsItems.forEach(news => updateWithAI(news));
                }, 800);
            }
        } else {
            grid.innerHTML = '<p style="text-align:center; grid-column: 1/-1; padding: 4rem;">산업 데이터를 검색 중입니다. 잠시만 기다려주세요.</p>';
        }
    } catch (error) {
        grid.innerHTML = '<p style="text-align:center; grid-column: 1/-1;">데이터 수집 중 오류가 발생했습니다.</p>';
    } finally {
        loader.style.display = 'none';
    }
}

function extractSource(str) {
    if (!str) return "주요언론";
    if (str.includes('hankyung')) return "한국경제";
    if (str.includes('mk.co.kr')) return "매일경제";
    if (str.includes('sedaily')) return "서울경제";
    if (str.includes('biz.chosun')) return "조선비즈";
    if (str.includes('yonhap')) return "연합뉴스";
    return str.split('.')[0] || "산업뉴스";
}

function createReportCard(news, info) {
    const date = new Date(news.pubDate).toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' });
    
    return `
        <article class="report-card" id="card-${news.id}">
            <span class="industry-label" style="color:${info.accent}">${info.label} ANALYSIS</span>
            <h2>${news.title}</h2>
            <div class="report-body">
                <div class="analysis-section" style="border-left-color:${info.accent}">
                    <span class="analysis-title" style="color:${info.accent}">CORE INSIGHT</span>
                    <p class="analysis-text" id="summary-${news.id}">AI 심층 분석 중...</p>
                </div>
            </div>
            <div class="report-footer">
                <span class="source-info">${news.sourceName} | ${date}</span>
                <a href="${news.link}" target="_blank" class="btn-report">원문 읽기</a>
            </div>
        </article>
    `;
}

async function updateWithAI(news) {
    if (!activeModel) return;

    const summaryEl = document.getElementById(`summary-${news.id}`);
    if (!summaryEl) return;

    try {
        const textToAnalyze = `제목: ${news.title}\n설명: ${(news.description || '').replace(/<[^>]*>?/gm, '')}`;
        const url = `https://generativelanguage.googleapis.com/v1beta/${activeModel}:generateContent?key=${geminiApiKey}`;
        
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{
                    parts: [{ text: `산업 분석가로서 다음 뉴스의 핵심 인사이트를 요약해줘. \n\n${textToAnalyze}` }]
                }]
            })
        });

        const data = await response.json();
        const aiResponse = data.candidates[0].content.parts[0].text;
        
        summaryEl.innerHTML = aiResponse.trim();
        summaryEl.closest('.report-card').style.borderColor = 'var(--accent)';
    } catch (e) {
        summaryEl.innerHTML = "분석 리포트 생성 실패";
    }
}
