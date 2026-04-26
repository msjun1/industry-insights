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
    fetchIndustryNews();
});

async function findBestModel() {
    try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${geminiApiKey}`);
        const data = await response.json();
        if (data.models) {
            const best = data.models.find(m => m.supportedGenerationMethods.includes('generateContent') && (m.name.includes('flash') || m.name.includes('pro')));
            if (best) activeModel = best.name;
        }
    } catch (e) {}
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
            const newsItems = data.items.slice(0, 15).map(item => {
                // 제목에서 실제 뉴스 제목과 언론사 분리 (보통 "제목 - 언론사" 형식)
                const parts = item.title.split(' - ');
                const cleanTitle = parts.slice(0, -1).join(' - ') || item.title;
                const sourceName = parts.length > 1 ? parts[parts.length - 1] : "산업뉴스";

                return {
                    ...item,
                    title: cleanTitle,
                    sourceName: sourceName,
                    id: Math.random().toString(36).substr(2, 9)
                };
            });
            
            grid.innerHTML = newsItems.map(news => createReportCard(news, catInfo)).join('');
            if (geminiApiKey) {
                setTimeout(() => {
                    newsItems.forEach(news => updateWithAI(news));
                }, 800);
            }
        } else {
            grid.innerHTML = '<p style="text-align:center; grid-column: 1/-1; padding: 4rem;">데이터 검색 중...</p>';
        }
    } catch (error) {
        grid.innerHTML = '<p style="text-align:center; grid-column: 1/-1;">오류 발생</p>';
    } finally {
        loader.style.display = 'none';
    }
}

function createReportCard(news, info) {
    const pubDate = new Date(news.pubDate);
    const dateStr = pubDate.toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' });
    const timeStr = pubDate.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
    
    return `
        <article class="report-card" id="card-${news.id}">
            <span class="industry-label" style="color:${info.accent}">${info.label} ANALYSIS</span>
            <h2>${news.title}</h2>
            <div class="report-body">
                <div class="analysis-section" style="border-left-color:${info.accent}">
                    <span class="analysis-title" style="color:${info.accent}">CORE INSIGHT</span>
                    <p class="analysis-text" id="summary-${news.id}">AI 분석 대기 중...</p>
                </div>
            </div>
            <div class="report-footer">
                <span class="source-info">출처: ${news.sourceName} | ${dateStr} ${timeStr}</span>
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
                    parts: [{ text: `산업 분석 전문가로서 다음 뉴스를 "1문장"으로 핵심만 간결하게 요약해줘. \n\n${textToAnalyze}` }]
                }]
            })
        });
        const data = await response.json();
        const aiResponse = data.candidates[0].content.parts[0].text;
        summaryEl.innerHTML = aiResponse.trim();
        summaryEl.closest('.report-card').style.borderColor = 'var(--accent)';
    } catch (e) {
        summaryEl.innerHTML = "분석 지연";
    }
}
