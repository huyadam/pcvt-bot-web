/**
 * PCVT Bot v2 — Frontend Application
 * Giao diện: Chọn Skill → Form → Tiến trình → Tải kết quả
 */

// API URL: đọc từ localStorage (cho Vercel hybrid), fallback rỗng (cho localhost)
let API = localStorage.getItem('pcvt_api_url') || '';
let currentTaskId = null;
let pollInterval = null;
let uploadedFiles = [];

// ── DOM ─────────────────────────────────
const $ = s => document.querySelector(s);
const views = {
  skills: $('#view-skills'),
  form: $('#view-form'),
  progress: $('#view-progress')
};

// ── Init ────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  setupListeners();
  checkAI();
  loadDashboard();
  setInterval(checkAI, 30000);
  setInterval(loadDashboard, 10000);
});

// ── Navigation ──────────────────────────
function showView(name) {
  Object.values(views).forEach(v => v.classList.remove('active'));
  views[name].classList.add('active');
}

// ── Event Listeners ─────────────────────
function setupListeners() {
  // Skill tiles
  document.querySelectorAll('.skill-tile:not(.disabled)').forEach(tile => {
    tile.addEventListener('click', () => openSkillForm(tile.dataset.skill));
  });

  // Back buttons
  $('#back-to-skills').addEventListener('click', () => showView('skills'));
  $('#back-to-form').addEventListener('click', () => {
    if (pollInterval) clearInterval(pollInterval);
    showView('skills');
  });

  // Submit
  $('#submit-btn').addEventListener('click', submitTask);

  // New task
  $('#new-task-btn')?.addEventListener('click', () => showView('skills'));
  $('#retry-btn')?.addEventListener('click', () => showView('form'));

  // ── Settings Modal ──
  const modal = $('#settings-modal');
  const urlInput = $('#settings-api-url');
  if (modal) {
    // Load saved URL
    urlInput.value = API || '';

    $('#settings-btn').addEventListener('click', () => {
      modal.classList.remove('hidden');
      urlInput.value = API || '';
    });
    $('#settings-close').addEventListener('click', () => modal.classList.add('hidden'));
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    });

    // Test connection
    $('#settings-test').addEventListener('click', async () => {
      const url = urlInput.value.trim().replace(/\/+$/, '');
      const status = $('#settings-status');
      if (!url) { status.className = 'settings-status err'; status.textContent = '⚠️ Nhập URL trước'; return; }
      status.className = 'settings-status'; status.style.display = 'block';
      status.textContent = '⏳ Đang kiểm tra...'; status.style.color = 'var(--text-secondary)';
      try {
        const res = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(5000) });
        const data = await res.json();
        if (data.status === 'ok') {
          status.className = 'settings-status ok';
          status.textContent = `✅ Kết nối OK! Server: ${url}`;
        } else {
          status.className = 'settings-status err';
          status.textContent = '❌ Server phản hồi không đúng';
        }
      } catch (err) {
        status.className = 'settings-status err';
        status.textContent = `❌ Không kết nối được: ${err.message}`;
      }
    });

    // Save
    $('#settings-save').addEventListener('click', () => {
      const url = urlInput.value.trim().replace(/\/+$/, '');
      API = url;
      localStorage.setItem('pcvt_api_url', url);
      modal.classList.add('hidden');
      toast(`💾 Đã lưu API: ${url || '(localhost)'}`, 'success');
      checkAI();
    });
  }
}

// ── AI Health Check ─────────────────────
async function checkAI() {
  const badge = $('#ai-status');
  const dot = badge.querySelector('.status-dot');
  const text = badge.querySelector('span:last-child');

  try {
    const res = await fetch(`${API}/api/chat/health`);
    const data = await res.json();
    if (data.ai === 'connected') {
      dot.className = 'status-dot connected';
      text.textContent = `AI: ${data.model || 'Sẵn sàng'}`;
    } else {
      dot.className = 'status-dot disconnected';
      text.textContent = 'AI chưa kết nối';
    }
  } catch {
    dot.className = 'status-dot disconnected';
    text.textContent = 'Server offline';
  }
}

// ── Skill Form ──────────────────────────
let currentSkill = 'ppt-master';

const SKILL_FORMS = {
  'ppt-master': {
    icon: '📊', title: 'Tạo báo cáo PPT', btnText: '🚀 Bắt đầu tạo PPT',
    fields: `
      <div class="form-group">
        <label class="form-label">Tên báo cáo *</label>
        <input class="form-input" id="input-name" placeholder="VD: Bao_cao_giao_ban_T4">
      </div>
      <div class="form-group">
        <label class="form-label">Định dạng</label>
        <select class="form-select" id="input-format">
          <option value="ppt169">PPT 16:9 (Widescreen)</option>
          <option value="ppt43">PPT 4:3 (Classic)</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">Phong cách</label>
        <select class="form-select" id="input-style">
          <option value="government">Hành chính (EVN)</option>
          <option value="consulting">Tư vấn</option>
          <option value="tech">Công nghệ</option>
        </select>
      </div>`,
    fileLabel: 'File đính kèm *', fileHint: 'Hỗ trợ: .docx, .pdf, .md',
    fileAccept: '.docx,.pdf,.md,.doc,.txt'
  },
  'audit-xet-thau': {
    icon: '🏗️', title: 'Audit xét thầu', btnText: '🔍 Bắt đầu đánh giá',
    multiFile: true,
    fields: `
      <div class="form-group">
        <label class="form-label">Tên gói thầu *</label>
        <input class="form-input" id="input-name" placeholder="VD: Gói thầu SCL lưới điện năm 2026">
      </div>
      <div class="form-group">
        <label class="form-label">Loại gói thầu</label>
        <select class="form-select" id="input-packageType">
          <option value="auto">Tự động nhận diện</option>
          <option value="TCXL">Thi công xây lắp (TCXL)</option>
          <option value="TUVAN">Tư vấn</option>
          <option value="MUASAM">Mua sắm hàng hóa</option>
          <option value="KHAC">Khác</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">📋 File HSMT (Hồ sơ mời thầu) *</label>
        <div class="drop-zone" id="drop-zone-hsmt">
          <span class="drop-icon">📋</span>
          <span>Kéo thả HSMT vào đây</span>
          <span class="drop-hint">Hỗ trợ: .pdf, .docx, .zip</span>
        </div>
        <input type="file" id="file-hsmt" hidden multiple>
        <div id="file-list-hsmt" class="file-list"></div>
      </div>
      <div class="form-group">
        <label class="form-label">📦 File HSDT (Hồ sơ dự thầu) *</label>
        <div class="drop-zone" id="drop-zone-hsdt">
          <span class="drop-icon">📦</span>
          <span>Kéo thả HSDT vào đây</span>
          <span class="drop-hint">Hỗ trợ: .pdf, .zip, .rar, .7z</span>
        </div>
        <input type="file" id="file-hsdt" hidden multiple>
        <div id="file-list-hsdt" class="file-list"></div>
      </div>
      <div class="form-group">
        <label class="form-label">📊 File Báo cáo mẫu (tuỳ chọn)</label>
        <div class="drop-zone" id="drop-zone-report">
          <span class="drop-icon">📊</span>
          <span>Kéo thả file báo cáo mẫu (nếu có)</span>
          <span class="drop-hint">Nếu bỏ trống → AI tự tạo báo cáo. Hỗ trợ: .xlsx, .xls, .docx</span>
        </div>
        <input type="file" id="file-report" hidden>
        <div id="file-list-report" class="file-list"></div>
      </div>`,
    fileLabel: '', fileHint: '', fileAccept: ''
  },
  'lap-pakt': {
    icon: '⚡', title: 'Lập PAKT', btnText: '📝 Bắt đầu lập PA',
    fields: `
      <div class="form-group">
        <label class="form-label">Tên phương án *</label>
        <input class="form-input" id="input-name" placeholder="VD: PA thay MBA trạm An Nhơn 2">
      </div>
      <div class="form-group">
        <label class="form-label">Loại PA</label>
        <select class="form-select" id="input-loaiPA">
          <option value="auto">Tự động nhận diện</option>
          <option value="thay_mba">Thay MBA/TBA</option>
          <option value="xlsc_cap_ngam">XL sự cố Cáp ngầm</option>
          <option value="thay_giap_niu">Thay Giáp níu</option>
          <option value="thay_thiet_bi">Thay Thiết bị</option>
          <option value="di_doi_tru">Di dời trụ</option>
          <option value="thay_tru">Thay/Trồng trụ</option>
          <option value="xu_ly_mat_at">Xử lý MAT</option>
          <option value="chia_luoi">Chia lưới hạ thế</option>
          <option value="giam_ton_that">Giảm tổn thất</option>
          <option value="cap_dien_kh">Cấp điện KH</option>
          <option value="chong_roi">Lắp chống rơi</option>
          <option value="thay_day_tt">Thay dây trung thế</option>
          <option value="ngan_ngua_qua_tai">Ngăn ngừa quá tải</option>
          <option value="luoi_dien_ht">SC Lưới điện HT</option>
          <option value="chung">Khác</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">Tên trạm / Tuyến</label>
        <input class="form-input" id="input-tenTram" placeholder="VD: An Nhơn 2">
      </div>
      <div class="form-group">
        <label class="form-label">Địa điểm thi công</label>
        <input class="form-input" id="input-diaDiem" placeholder="VD: Phường 3, TP. Vũng Tàu">
      </div>
      <div class="form-group">
        <label class="form-label">Nguồn vốn</label>
        <select class="form-select" id="input-nguonVon">
          <option value="SCTX">SCTX</option>
          <option value="SCL">SCL</option>
          <option value="ĐTXD">ĐTXD</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">Thời gian thi công</label>
        <input class="form-input" id="input-thoiGian" placeholder="VD: Tháng 05/2026">
      </div>`,
    fileLabel: 'File đính kèm (tuỳ chọn)', fileHint: 'BBKSHT, hình ảnh hiện trạng...',
    fileAccept: '.pdf,.docx,.jpg,.png,.xlsx'
  },
  'phan-tich-kd': {
    icon: '📈', title: 'Phân tích Kinh doanh', btnText: '📊 Bắt đầu phân tích',
    fields: `
      <div class="form-group">
        <label class="form-label">Tên báo cáo *</label>
        <input class="form-input" id="input-name" placeholder="VD: Phân tích KH 3 pha bất thường T4">
      </div>
      <div class="form-group">
        <label class="form-label">Yêu cầu phân tích</label>
        <textarea class="form-textarea" id="input-yeuCau" placeholder="VD: Lọc KH sinh hoạt có sản lượng tăng trên 200%..."></textarea>
      </div>
      <div class="form-group">
        <label class="form-label">Loại báo cáo</label>
        <select class="form-select" id="input-loaiBaoCao">
          <option value="tong_hop">Tổng hợp</option>
          <option value="bat_thuong">KH bất thường</option>
          <option value="3_pha">KH 3 pha</option>
          <option value="san_luong">Sản lượng</option>
        </select>
      </div>`,
    fileLabel: 'File dữ liệu Excel *', fileHint: 'Upload file Tong_KH_*.xlsx',
    fileAccept: '.xlsx,.xls,.csv'
  },
  'soan-van-ban': {
    icon: '📝', title: 'Soạn văn bản', btnText: '✍️ Bắt đầu soạn',
    fields: `
      <div class="form-group">
        <label class="form-label">Tiêu đề văn bản *</label>
        <input class="form-input" id="input-name" placeholder="VD: V/v báo cáo tình hình SXKD tháng 4/2026">
      </div>
      <div class="form-group">
        <label class="form-label">Loại văn bản</label>
        <select class="form-select" id="input-loaiVanBan">
          <option value="cong_van">Công văn</option>
          <option value="to_trinh">Tờ trình</option>
          <option value="email">Email</option>
          <option value="bien_ban">Biên bản</option>
          <option value="bao_cao">Báo cáo</option>
          <option value="thong_bao">Thông báo</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">Nội dung chính</label>
        <textarea class="form-textarea" id="input-noiDung" placeholder="Mô tả nội dung cần soạn..."></textarea>
      </div>
      <div class="form-group">
        <label class="form-label">Người nhận</label>
        <input class="form-input" id="input-nguoiNhan" placeholder="VD: Ban Giám đốc PCVT">
      </div>`,
    fileLabel: 'File tham khảo (tuỳ chọn)', fileHint: 'Tài liệu liên quan, mẫu...',
    fileAccept: '.docx,.pdf,.txt,.md'
  },
  'tao-so-do': {
    icon: '🎨', title: 'Tạo sơ đồ', btnText: '🎨 Bắt đầu vẽ',
    fields: `
      <div class="form-group">
        <label class="form-label">Tên sơ đồ *</label>
        <input class="form-input" id="input-name" placeholder="VD: Quy trình xử lý sự cố lưới điện">
      </div>
      <div class="form-group">
        <label class="form-label">Loại sơ đồ</label>
        <select class="form-select" id="input-loaiSoDo">
          <option value="auto">Tự động nhận diện</option>
          <option value="flowchart">Lưu đồ (Flowchart)</option>
          <option value="architecture">Kiến trúc hệ thống</option>
          <option value="sequence">Tuần tự (Sequence)</option>
          <option value="swimlane">Swimlane (đa phòng ban)</option>
          <option value="tree">Cây tổ chức (Tree)</option>
          <option value="timeline">Dòng thời gian</option>
          <option value="er">ER / Data model</option>
          <option value="state">State machine</option>
          <option value="layers">Layer stack</option>
          <option value="venn">Venn</option>
          <option value="pyramid">Pyramid / Funnel</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">Mô tả nội dung</label>
        <textarea class="form-textarea" id="input-moTa" placeholder="Mô tả các thành phần, quy trình cần thể hiện..."></textarea>
      </div>
      <div class="form-group">
        <label class="form-label">Phong cách</label>
        <select class="form-select" id="input-phongCach">
          <option value="evn">EVN/PCVT (cam đặc trưng)</option>
          <option value="minimal">Tối giản</option>
          <option value="tech">Công nghệ</option>
        </select>
      </div>`,
    fileLabel: 'File tham khảo (tuỳ chọn)', fileHint: 'Tài liệu mô tả quy trình...',
    fileAccept: '.txt,.md,.docx,.pdf'
  }
};

function openSkillForm(skillId) {
  currentSkill = skillId;
  uploadedFiles = [];
  // Reset multi-file stores
  window._auditFiles = { hsmt: [], hsdt: [], report: [] };
  renderFileList();
  
  const config = SKILL_FORMS[skillId] || SKILL_FORMS['ppt-master'];
  
  $('#form-icon').textContent = config.icon;
  $('#form-title').textContent = config.title;
  $('#submit-btn').textContent = config.btnText;
  
  // Render dynamic fields
  const body = $('#form-body');
  
  if (config.multiFile) {
    // Skill có multi-file (audit) → fields đã chứa drop zones riêng
    body.innerHTML = config.fields + `
      <div class="form-group">
        <label class="form-label">Ghi chú (tuỳ chọn)</label>
        <textarea class="form-textarea" id="input-notes" placeholder="Yêu cầu thêm..."></textarea>
      </div>
    `;
    // Bind 3 drop zones
    bindDropZone('drop-zone-hsmt', 'file-hsmt', 'file-list-hsmt', 'hsmt');
    bindDropZone('drop-zone-hsdt', 'file-hsdt', 'file-list-hsdt', 'hsdt');
    bindDropZone('drop-zone-report', 'file-report', 'file-list-report', 'report');
  } else {
    body.innerHTML = config.fields + `
      <div class="form-group">
        <label class="form-label">${config.fileLabel}</label>
        <div class="drop-zone" id="drop-zone">
          <span class="drop-icon">📁</span>
          <span>Nhấn để chọn file hoặc kéo thả vào đây</span>
          <span class="drop-hint">${config.fileHint}</span>
        </div>
        <input type="file" id="file-input" hidden accept="${config.fileAccept}">
        <div id="file-list" class="file-list"></div>
      </div>
      <div class="form-group">
        <label class="form-label">Ghi chú (tuỳ chọn)</label>
        <textarea class="form-textarea" id="input-notes" placeholder="Yêu cầu thêm..."></textarea>
      </div>
    `;
    // Bind single drop zone
    const dropZone = $('#drop-zone');
    const fileInput = $('#file-input');
    dropZone.addEventListener('click', () => fileInput.click());
    dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('dragover'); });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
    dropZone.addEventListener('drop', e => { e.preventDefault(); dropZone.classList.remove('dragover'); handleFiles(e.dataTransfer.files); });
    fileInput.addEventListener('change', () => handleFiles(fileInput.files));
  }
  
  showView('form');
}

// Bind a drop zone to a specific file category
function bindDropZone(zoneId, inputId, listId, category) {
  const zone = document.getElementById(zoneId);
  const input = document.getElementById(inputId);
  console.log(`[DEBUG] bindDropZone: zone=${zoneId}`, !!zone, `input=${inputId}`, !!input);
  if (!zone || !input) {
    console.error(`[DEBUG] MISSING: zone=${!!zone} input=${!!input}`);
    return;
  }
  zone.addEventListener('click', (e) => {
    // Ngăn click trên button remove bên trong
    if (e.target.closest('.file-remove')) return;
    console.log(`[DEBUG] Click zone: ${zoneId}`);
    input.click();
  });
  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('dragover'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
  zone.addEventListener('drop', e => {
    e.preventDefault(); zone.classList.remove('dragover');
    console.log(`[DEBUG] Drop on: ${zoneId}, files:`, e.dataTransfer.files.length);
    handleFilesCategory(e.dataTransfer.files, category, listId);
  });
  input.addEventListener('change', () => {
    console.log(`[DEBUG] File change on: ${inputId}, files:`, input.files.length);
    toast(`Đang upload ${input.files.length} file...`, 'success');
    handleFilesCategory(input.files, category, listId);
  });
}

async function handleFilesCategory(fileList, category, listId) {
  console.log(`[DEBUG] handleFilesCategory: ${category}, files:`, fileList.length);
  for (const file of fileList) {
    console.log(`[DEBUG] Uploading: ${file.name} (${(file.size/1024/1024).toFixed(1)}MB)`);
    toast(`⏳ Đang upload: ${file.name}...`);
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await fetch(`${API}/api/upload`, { method: 'POST', body: formData });
      console.log(`[DEBUG] Upload response:`, res.status);
      const data = await res.json();
      console.log(`[DEBUG] Upload data:`, data);
      if (data.filename) {
        const entry = { name: file.name, serverName: data.filename, category };
        window._auditFiles[category].push(entry);
        uploadedFiles.push(entry);
        toast(`✅ Upload OK: ${file.name}`, 'success');
      } else if (data.error) {
        toast(`❌ ${data.error}`, 'error');
      }
    } catch (err) {
      console.error(`[DEBUG] Upload error:`, err);
      toast(`❌ Lỗi upload: ${err.message}`, 'error');
    }
  }
  renderCategoryFileList(category, listId);
}

function renderCategoryFileList(category, listId) {
  const list = document.getElementById(listId);
  if (!list) return;
  const files = window._auditFiles[category] || [];
  console.log(`[DEBUG] renderCategoryFileList: ${category}, count:`, files.length);
  if (files.length === 0) { list.innerHTML = ''; return; }
  list.innerHTML = files.map((f, i) => `
    <div class="file-item">
      <span class="file-name">📎 ${f.name}</span>
      <button class="file-remove" data-cat="${category}" data-idx="${i}" data-list="${listId}">✕</button>
    </div>
  `).join('');
  list.querySelectorAll('.file-remove').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const cat = btn.dataset.cat;
      const idx = +btn.dataset.idx;
      window._auditFiles[cat].splice(idx, 1);
      uploadedFiles = uploadedFiles.filter(f => f !== window._auditFiles[cat][idx]);
      renderCategoryFileList(cat, btn.dataset.list);
    });
  });
}

// ── File Handling ───────────────────────
async function handleFiles(fileList) {
  for (const file of fileList) {
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await fetch(`${API}/api/upload`, { method: 'POST', body: formData });
      const data = await res.json();
      if (data.filename) uploadedFiles.push({ name: file.name, serverName: data.filename });
    } catch (err) { toast(`Lỗi upload: ${err.message}`, 'error'); }
  }
  renderFileList();
}

function renderFileList() {
  const list = $('#file-list');
  if (!list) return;
  if (uploadedFiles.length === 0) { list.innerHTML = ''; return; }
  list.innerHTML = uploadedFiles.map((f, i) => `
    <div class="file-item">
      <span class="file-name">📎 ${f.name}</span>
      <button class="file-remove" data-idx="${i}">✕</button>
    </div>
  `).join('');
  list.querySelectorAll('.file-remove').forEach(btn => {
    btn.addEventListener('click', () => { uploadedFiles.splice(+btn.dataset.idx, 1); renderFileList(); });
  });
}

// ── Submit Task ─────────────────────────
async function submitTask() {
  const name = ($('#input-name') || {}).value?.trim() || 'Task';

  const btn = $('#submit-btn');
  btn.disabled = true;
  btn.textContent = '⏳ Đang gửi...';

  console.log('[DEBUG] submitTask called, skill:', currentSkill, 'name:', name);
  console.log('[DEBUG] uploadedFiles:', uploadedFiles.length, uploadedFiles);
  console.log('[DEBUG] _auditFiles:', window._auditFiles);

  // Build params theo skill
  let params = { name, notes: ($('#input-notes') || {}).value || '' };
  
  if (currentSkill === 'ppt-master') {
    params.format = ($('#input-format') || {}).value || 'ppt169';
    params.style = ($('#input-style') || {}).value || 'government';
  } else if (currentSkill === 'audit-xet-thau') {
    params.packageName = name;
    params.packageType = ($('#input-packageType') || {}).value || 'auto';
    // Phân loại file theo category
    params.fileCategories = {
      hsmt: (window._auditFiles?.hsmt || []).map(f => f.serverName),
      hsdt: (window._auditFiles?.hsdt || []).map(f => f.serverName),
      report: (window._auditFiles?.report || []).map(f => f.serverName)
    };
    params.autoReport = (window._auditFiles?.report || []).length === 0;
  } else if (currentSkill === 'lap-pakt') {
    params.tenPA = name;
    params.loaiPA = ($('#input-loaiPA') || {}).value || 'auto';
    params.tenTram = ($('#input-tenTram') || {}).value || '';
    params.diaDiem = ($('#input-diaDiem') || {}).value || '';
    params.nguonVon = ($('#input-nguonVon') || {}).value || 'SCTX';
    params.thoiGian = ($('#input-thoiGian') || {}).value || '';
  } else if (currentSkill === 'phan-tich-kd') {
    params.yeuCau = ($('#input-yeuCau') || {}).value || '';
    params.loaiBaoCao = ($('#input-loaiBaoCao') || {}).value || 'tong_hop';
  } else if (currentSkill === 'soan-van-ban') {
    params.loaiVanBan = ($('#input-loaiVanBan') || {}).value || 'cong_van';
    params.noiDung = ($('#input-noiDung') || {}).value || '';
    params.nguoiNhan = ($('#input-nguoiNhan') || {}).value || '';
  } else if (currentSkill === 'tao-so-do') {
    params.loaiSoDo = ($('#input-loaiSoDo') || {}).value || 'auto';
    params.moTa = ($('#input-moTa') || {}).value || '';
    params.phongCach = ($('#input-phongCach') || {}).value || 'evn';
  }

  const payload = {
    skillId: currentSkill,
    params,
    fileNames: uploadedFiles.map(f => f.serverName)
  };
  console.log('[DEBUG] Sending task:', JSON.stringify(payload).substring(0, 500));
  toast('⏳ Đang gửi tác vụ...', 'success');

  try {
    const res = await fetch(`${API}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    console.log('[DEBUG] Task response status:', res.status);
    const data = await res.json();
    console.log('[DEBUG] Task response data:', data);
    if (data.ok) {
      currentTaskId = data.taskId;
      toast(`✅ Task tạo OK: ${data.taskId}`, 'success');
      showView('progress');
      startPolling();
    } else {
      toast(data.error || 'Lỗi tạo tác vụ', 'error');
    }
  } catch (err) {
    console.error('[DEBUG] Task submit error:', err);
    toast(`❌ Lỗi: ${err.message}`, 'error');
  }

  btn.disabled = false;
  btn.textContent = SKILL_FORMS[currentSkill]?.btnText || '🚀 Bắt đầu';
}

// ── Poll Task Status ────────────────────
function startPolling() {
  // Reset UI
  $('#result-section').classList.add('hidden');
  $('#error-section').classList.add('hidden');
  $('#progress-title').textContent = '📊 Đang xử lý...';
  $('#progress-percent').textContent = '0%';
  $('#progress-bar').style.width = '0%';
  $('#steps-list').innerHTML = '<div style="color:var(--text-muted);font-size:14px">Đang khởi tạo...</div>';

  pollInterval = setInterval(async () => {
    try {
      const res = await fetch(`${API}/api/tasks/${currentTaskId}`);
      const task = await res.json();
      updateProgressUI(task);

      if (task.status === 'done' || task.status === 'error') {
        clearInterval(pollInterval);
        pollInterval = null;
      }
    } catch (err) {
      console.error('Poll error:', err);
    }
  }, 1000);
}

function updateProgressUI(task) {
  // Progress bar
  $('#progress-percent').textContent = `${task.progress}%`;
  $('#progress-bar').style.width = `${task.progress}%`;

  // Steps
  if (task.steps?.length > 0) {
    $('#steps-list').innerHTML = task.steps.map((step, i) => {
      const statusIcon = step.status === 'done' ? '✅'
        : step.status === 'running' ? '<div class="spinner"></div>'
        : step.status === 'error' ? '❌'
        : '○';

      const duration = step.duration ? `${(step.duration / 1000).toFixed(1)}s` : '';
      const output = step.output ? `<div style="font-size:12px;color:var(--text-muted);margin-top:2px">${step.output}</div>` : '';

      return `
        <div class="step-item ${step.status}">
          <div class="step-status">${statusIcon}</div>
          <div class="step-name">
            ${step.icon || ''} ${step.name}
            ${output}
          </div>
          <div class="step-time">${duration}</div>
        </div>
      `;
    }).join('');
  }

  // Done
  if (task.status === 'done' && task.result) {
    $('#progress-title').textContent = '✅ Hoàn tất!';
    const sizeMB = (task.result.fileSize / 1024 / 1024).toFixed(1);
    $('#result-info').textContent = `${task.result.fileName} (${sizeMB} MB)`;
    $('#download-btn').href = `${API}/api/tasks/${task.id}/download`;
    $('#result-section').classList.remove('hidden');
  }

  // Error
  if (task.status === 'error') {
    $('#progress-title').textContent = '❌ Có lỗi';
    $('#error-message').textContent = task.error || 'Lỗi không xác định';
    $('#error-section').classList.remove('hidden');
  }
}

// ── Utilities ───────────────────────────
function toast(text, type = 'success') {
  const container = $('#toast-container');
  const div = document.createElement('div');
  div.className = `toast ${type}`;
  div.textContent = text;
  container.appendChild(div);
  setTimeout(() => { div.style.opacity = '0'; setTimeout(() => div.remove(), 300); }, 3000);
}

// ── Dashboard ───────────────────────────
async function loadDashboard() {
  await Promise.all([loadStats(), loadHistory()]);
}

async function loadStats() {
  try {
    const res = await fetch(`${API}/api/tasks/stats`);
    const stats = await res.json();

    $('#dash-running').textContent = stats.running;
    $('#dash-queued').textContent = stats.queued;
    $('#dash-done').textContent = stats.done;

    // Ước tính thời gian chờ
    if (stats.queued > 0 || stats.running > 0) {
      const waitMin = Math.ceil(stats.estimatedWaitMs / 60000);
      $('#dash-wait').textContent = waitMin > 0 ? `~${waitMin} phút` : '< 1 phút';
    } else {
      $('#dash-wait').textContent = '—';
    }
  } catch { /* silent */ }
}

async function loadHistory() {
  try {
    const res = await fetch(`${API}/api/tasks`);
    const data = await res.json();
    const container = $('#task-history');

    if (!data.tasks || data.tasks.length === 0) {
      container.innerHTML = '<p class="text-muted">Chưa có tác vụ nào</p>';
      return;
    }

    container.innerHTML = data.tasks.map(t => {
      const icon = t.status === 'done' ? '✅'
        : t.status === 'running' ? '⏳'
        : t.status === 'error' ? '❌'
        : '🕐';

      const skillLabel = { 'ppt-master': 'Tạo PPT' }[t.skillId] || t.skillId;
      const time = new Date(t.createdAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });

      const action = t.status === 'done'
        ? `<a class="btn btn-secondary" style="padding:4px 10px;font-size:12px" href="${API}/api/tasks/${t.id}/download">📥 Tải</a>`
        : t.status === 'running'
        ? `<span style="font-size:12px;color:var(--accent)">${t.progress}%</span>`
        : '';

      return `
        <div class="history-item" onclick="viewTask('${t.id}')">
          <span class="history-status">${icon}</span>
          <div class="history-info">
            <div class="history-name">${skillLabel}</div>
            <div class="history-meta">${time} • ${t.status === 'done' ? 'Hoàn tất' : t.status === 'running' ? 'Đang chạy' : t.status === 'error' ? 'Lỗi' : 'Chờ'}</div>
          </div>
          <div class="history-action">${action}</div>
        </div>
      `;
    }).join('');
  } catch { /* silent */ }
}

function viewTask(taskId) {
  currentTaskId = taskId;
  showView('progress');
  startPolling();
}
