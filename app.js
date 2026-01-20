// 默认配置
const DEFAULT_SETTINGS = {
    skus: "A8001, A8002, B9001, C1024, T-SHIRT-01, REF-2024",
    colors: "黑色, 白色, 红色, 蓝色, 藏青, 米色, 灰色, Black, White, Red, Blue, Noir, Blanc, Rouge, Bleu, Vert, Jaune, Gris, Rose",
    sizes: "S, M, L, XL, XXL, 160/84A, 165/88A, 170/92A, 175/96A, 180/100A, 36, 38, 40, 42, 44, 46"
};

// 状态管理
let state = {
    inventory: JSON.parse(localStorage.getItem('inventory') || '[]'),
    settings: JSON.parse(localStorage.getItem('settings') || JSON.stringify(DEFAULT_SETTINGS))
};

// 初始化
document.addEventListener('DOMContentLoaded', () => {
    loadSettings();
    renderInventory();
    
    // 恢复上次使用的位置
    const lastLocation = localStorage.getItem('lastLocation');
    if (lastLocation) {
        document.getElementById('input-location').value = lastLocation;
    }

    // 初始化时间为当前时间
    resetDateTime();
});

function resetDateTime() {
    const now = new Date();
    // 格式化为 datetime-local 需要的 YYYY-MM-DDTHH:mm 格式
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const formatted = `${year}-${month}-${day}T${hours}:${minutes}`;
    
    document.getElementById('input-date').value = formatted;
}

// ----------------------
// 页面切换逻辑
// ----------------------
function switchTab(tabName) {
    // 隐藏所有视图
    document.getElementById('view-scan').classList.add('hidden');
    document.getElementById('view-inventory').classList.add('hidden');
    document.getElementById('view-settings').classList.add('hidden');
    
    // 重置 Tab 样式
    ['scan', 'inventory', 'settings'].forEach(t => {
        const btn = document.getElementById(`tab-${t}`);
        btn.classList.remove('text-blue-600', 'border-b-2', 'border-blue-600', 'bg-blue-50');
        btn.classList.add('text-gray-500');
    });

    // 显示目标视图
    document.getElementById(`view-${tabName}`).classList.remove('hidden');
    
    // 高亮目标 Tab
    const activeBtn = document.getElementById(`tab-${tabName}`);
    activeBtn.classList.remove('text-gray-500');
    activeBtn.classList.add('text-blue-600', 'border-b-2', 'border-blue-600', 'bg-blue-50');

    if (tabName === 'inventory') {
        renderInventory();
    }
}

// ----------------------
// 资料库/设置逻辑
// ----------------------
function loadSettings() {
    document.getElementById('setting-skus').value = state.settings.skus;
    document.getElementById('setting-colors').value = state.settings.colors;
    document.getElementById('setting-sizes').value = state.settings.sizes;
}

function saveSettings() {
    state.settings = {
        skus: document.getElementById('setting-skus').value,
        colors: document.getElementById('setting-colors').value,
        sizes: document.getElementById('setting-sizes').value
    };
    localStorage.setItem('settings', JSON.stringify(state.settings));
    alert('Settings Saved! / 资料库已保存！\n识别时将优先匹配这些内容。');
}

function getListFromSetting(key) {
    return state.settings[key].split(/[,，\n]+/).map(item => item.trim()).filter(item => item);
}

// ----------------------
// OCR 与 图像处理逻辑
// ----------------------
async function handleImageUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    // 显示预览
    const imgPreview = document.getElementById('image-preview');
    const container = document.getElementById('image-preview-container');
    imgPreview.src = URL.createObjectURL(file);
    container.classList.remove('hidden');

    // 重置结果
    document.getElementById('result-form').classList.add('hidden');
    document.getElementById('ocr-status').classList.remove('hidden');
    document.getElementById('ocr-status-text').innerText = "正在初始化识别引擎 / Initialisation...";

    try {
        // 开始识别
        await performOCR(file);
    } catch (error) {
        console.error(error);
        alert('识别失败 / Erreur de reconnaissance: ' + error.message);
        document.getElementById('ocr-status').classList.add('hidden');
    }
}

async function performOCR(imageFile) {
    const statusText = document.getElementById('ocr-status-text');
    
    // 使用 Tesseract.js
    // 注意：第一次运行需要下载语言包，可能会慢
    statusText.innerText = "正在识别 (首次运行需下载语言包) / Reconnaissance...";
    
    // 加载 中文简体 + 英文 + 法文
    const worker = await Tesseract.createWorker('chi_sim+eng+fra'); 
    
    statusText.innerText = "正在分析图片 / Analyse en cours...";
    const ret = await worker.recognize(imageFile);
    console.log(ret.data.text);
    
    statusText.innerText = "识别完成 / Terminé...";
    await worker.terminate();

    // 显示结果表单
    document.getElementById('ocr-status').classList.add('hidden');
    document.getElementById('result-form').classList.remove('hidden');
    
    // 填充原始文本供调试
    document.getElementById('raw-text').innerText = ret.data.text;

    // 解析并填入表单
    parseAndFill(ret.data.text);
}

function parseAndFill(text) {
    // 1. 尝试匹配资料库 (白名单)
    const knownSkus = getListFromSetting('skus');
    const knownColors = getListFromSetting('colors');
    const knownSizes = getListFromSetting('sizes');

    // 简单的匹配逻辑：看文本里是否包含白名单里的词
    // 优先匹配更长的词，防止误判 (例如 "XL" 和 "L")
    const match = (list) => {
        // 按长度降序排序，优先匹配长词
        const sortedList = [...list].sort((a, b) => b.length - a.length);
        for (const item of sortedList) {
            // 忽略大小写，且移除空格干扰
            const cleanText = text.replace(/\s+/g, '').toLowerCase();
            const cleanItem = item.replace(/\s+/g, '').toLowerCase();
            if (cleanText.includes(cleanItem)) {
                return item;
            }
        }
        return null;
    };

    const foundSku = match(knownSkus);
    const foundColor = match(knownColors);
    const foundSize = match(knownSizes);

    // 2. 如果白名单没找到，尝试简单的正则提取 (兜底)
    // 简单的正则示例，实际可能很复杂
    const regexSku = /(?:款号|货号|Style|No\.?|Ref)\s*[:：.]?\s*([A-Za-z0-9\-]+)/i;
    // const regexColor = ... 
    
    // 填入输入框
    if (foundSku) document.getElementById('input-sku').value = foundSku;
    else {
        // 尝试正则
        const m = text.match(regexSku);
        if (m) document.getElementById('input-sku').value = m[1];
    }

    if (foundColor) document.getElementById('input-color').value = foundColor;
    if (foundSize) document.getElementById('input-size').value = foundSize;
}

// ----------------------
// 库存管理逻辑
// ----------------------
function saveInventory() {
    const location = document.getElementById('input-location').value.trim();
    const dateInput = document.getElementById('input-date').value;
    const sku = document.getElementById('input-sku').value.trim();
    const color = document.getElementById('input-color').value.trim();
    const size = document.getElementById('input-size').value.trim();
    const qty = parseInt(document.getElementById('input-qty').value) || 1;

    if (!location) {
        alert('请先输入“盘点位置” / Veuillez entrer le lieu');
        document.getElementById('input-location').focus();
        return;
    }

    if (!sku) {
        alert('请输入或识别款号 / Veuillez entrer le Code Produit (SKU)');
        return;
    }

    // 记住位置，下次不用重新输
    localStorage.setItem('lastLocation', location);

    // 格式化日期显示 (将 2023-01-01T12:00 转换为更易读的格式，或者直接存字符串)
    const dateObj = dateInput ? new Date(dateInput) : new Date();
    const dateStr = dateObj.toLocaleString();

    const newItem = {
        id: Date.now(),
        location,
        sku,
        color,
        size,
        qty,
        date: dateStr
    };

    state.inventory.unshift(newItem); // 加到最前面
    localStorage.setItem('inventory', JSON.stringify(state.inventory));

    alert('入库成功！/ Enregistré avec succès !');
    
    // 重置表单，准备下一次扫描
    document.getElementById('image-preview-container').classList.add('hidden');
    document.getElementById('result-form').classList.add('hidden');
    document.getElementById('camera-input').value = '';
    document.getElementById('input-sku').value = '';
    document.getElementById('input-color').value = '';
    document.getElementById('input-size').value = '';
    
    // 自动切到列表页让用户确认? 不，通常连续扫描比较好。
}

function renderInventory() {
    const container = document.getElementById('inventory-list');
    if (state.inventory.length === 0) {
        container.innerHTML = '<div class="text-center text-gray-500 py-8">暂无数据 / Pas de données</div>';
        return;
    }

    container.innerHTML = state.inventory.map(item => `
        <div class="bg-white p-3 rounded shadow flex justify-between items-center border-l-4 border-blue-500">
            <div>
                <div class="flex items-center gap-2 mb-1">
                    <span class="bg-blue-100 text-blue-800 text-xs px-2 py-0.5 rounded font-bold">${item.location || '未知/Inconnu'}</span>
                    <span class="text-xs text-gray-400">${item.date}</span>
                </div>
                <div class="font-bold text-gray-800 text-lg">${item.sku}</div>
                <div class="text-sm text-gray-600 mt-1">
                    <span class="bg-gray-100 px-2 py-1 rounded mr-1">${item.color || '-'}</span>
                    <span class="bg-gray-100 px-2 py-1 rounded">${item.size || '-'}</span>
                </div>
            </div>
            <div class="text-xl font-bold text-blue-600">x${item.qty}</div>
        </div>
    `).join('');
}

function clearInventory() {
    if (confirm('确定要清空所有记录吗？/ Voulez-vous tout effacer ?')) {
        state.inventory = [];
        localStorage.setItem('inventory', '[]');
        renderInventory();
    }
}

function exportCSV() {
    if (state.inventory.length === 0) {
        alert('没有数据可导出 / Pas de données');
        return;
    }
    
    // CSV Header
    let csvContent = "data:text/csv;charset=utf-8,\uFEFF"; // BOM for Excel
    csvContent += "位置/Lieu,时间/Date,款号/SKU,颜色/Couleur,尺码/Taille,数量/Qté\n";
    
    state.inventory.forEach(item => {
        // 处理可能包含逗号的字段，加上双引号
        const loc = `"${item.location || ''}"`;
        const date = `"${item.date}"`;
        const sku = `"${item.sku}"`;
        const color = `"${item.color}"`;
        const size = `"${item.size}"`;
        
        csvContent += `${loc},${date},${sku},${color},${size},${item.qty}\n`;
    });
    
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    
    // 生成带时间的文件名: Inventaire_地点_20240101_1230.csv
    const now = new Date();
    const dateStr = now.getFullYear() +
                    String(now.getMonth() + 1).padStart(2, '0') +
                    String(now.getDate()).padStart(2, '0') + "_" +
                    String(now.getHours()).padStart(2, '0') +
                    String(now.getMinutes()).padStart(2, '0');
    
    // 获取地点并处理非法文件名字符
    let location = document.getElementById('input-location').value.trim();
    // 如果没填地点，默认为 "General"
    if (!location) location = "General";
    // 替换文件名中的非法字符(如 / \ : 等)为下划线
    location = location.replace(/[\\/:*?"<>|]/g, "_");

    link.setAttribute("download", `Inventaire_${location}_${dateStr}.csv`);
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    // 导出后询问是否清空
    setTimeout(() => {
        if (confirm('Excel 导出成功！\n是否清空当前列表，开始新一轮盘点？\n\nExportation réussie !\nVoulez-vous effacer la liste pour un nouvel inventaire ?')) {
            state.inventory = [];
            localStorage.setItem('inventory', '[]');
            renderInventory();
        }
    }, 500);
}

// ----------------------
// 辅助功能：弹窗选择
// ----------------------
let currentField = '';

function showSuggestions(field) {
    currentField = field;
    const listKey = field + 's'; // sku -> skus
    const list = getListFromSetting(listKey);
    
    const modalList = document.getElementById('modal-list');
    modalList.innerHTML = list.map(item => `
        <button onclick="selectItem('${item}')" class="w-full text-left px-4 py-3 border-b hover:bg-gray-50 active:bg-blue-50">
            ${item}
        </button>
    `).join('');
    
    let title = '选择 / Choisir';
    if (field === 'sku') title = '选择款号 / Choisir Code Produit';
    if (field === 'color') title = '选择颜色 / Choisir Couleur';
    if (field === 'size') title = '选择尺码 / Choisir Taille';

    document.getElementById('modal-title').innerText = title;
    document.getElementById('modal').classList.remove('hidden');
    document.getElementById('modal').classList.add('flex');
}

function selectItem(value) {
    document.getElementById(`input-${currentField}`).value = value;
    closeModal();
}

function closeModal() {
    document.getElementById('modal').classList.add('hidden');
    document.getElementById('modal').classList.remove('flex');
}

// ----------------------
// 配置导出导入逻辑
// ----------------------
function exportSettings() {
    // 获取当前配置
    const currentConfig = state.settings;
    const jsonStr = JSON.stringify(currentConfig);
    
    // 尝试写入剪贴板
    if (navigator.clipboard && window.isSecureContext) {
         navigator.clipboard.writeText(jsonStr).then(() => {
             alert("设置代码已复制！\n请发送给手机，在手机上点击“恢复设置”并粘贴。\n\nConfiguration copiée !");
         }).catch(() => {
             prompt("请复制以下代码 / Copiez ce code:", jsonStr);
         });
    } else {
        prompt("请复制以下代码 / Copiez ce code:", jsonStr);
    }
}

function importSettings() {
    const jsonStr = prompt("请在此粘贴设置代码 / Collez le code ici:");
    if (!jsonStr) return;
    
    try {
        const config = JSON.parse(jsonStr);
        // 简单校验
        if (typeof config.skus === 'string' && typeof config.colors === 'string') {
            state.settings = config;
            localStorage.setItem('settings', JSON.stringify(state.settings));
            
            // 刷新界面显示
            loadSettings();
            alert("设置已恢复！\nConfiguration restaurée !");
        } else {
            alert("代码格式错误 / Format invalide");
        }
    } catch (e) {
        alert("代码格式错误 / Format invalide");
    }
}
