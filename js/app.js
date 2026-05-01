/**
 * PCVT Bot v3 — Frontend Application (Vercel Edition)
 * Hybrid: Frontend trên Vercel + Backend local qua tunnel
 */

// ── API URL Management ──────────────────
function getApiUrl() {
  // Nếu chạy local (localhost) → gọi trực tiếp
  if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
    return location.origin;
  }
  // Nếu chạy trên Vercel → lấy từ localStorage
  return localStorage.getItem('pcvt_api_url') || '';
}

let API = getApiUrl();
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
  setupSettings();

  if (!API && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
    // Lần đầu trên Vercel → mở settings
    openSettings();
    updateConnectionUI('warn', '⚠️ Chưa cấu hình server. Click ⚙️ để kết nối.');
  } else {
    checkAI();
    loadDashboard();
  }
  setInterval(loadDashboard, 5000);
});

// ── Settings Modal ──────────────────────
function setupSettings() {
  const modal = $('#settings-modal');
  const overlay = modal?.querySelector('.modal-overlay');

  $('#settings-btn')?.addEventListener('click', openSettings);
  $('#settings-close')?.addEventListener('click', closeSettings);
  overlay?.addEventListener('click', closeSettings);
  $('#test-conn-btn')?.addEventListener('click', testConnection);
  $('#save-api-btn')?.addEventListener('click', saveApiUrl);

  // Pre-fill
  const input = $('#input-api-url');
  if (input) input.value = localStorage.getItem('pcvt_api_url') || '';
}

function openSettings() {
  $('#settings-modal')?.classList.remove('hidden');
  const input = $('#input-api-url');
  if (input) input.value = API || localStorage.getItem('pcvt_api_url') || '';
}

function closeSettings() {
  $('#settings-modal')?.classList.add('hidden');
}

async function testConnection() {
  const url = $('#input-api-url')?.value?.trim().replace(/\/+$/, '');
  if (!url) { updateConnectionUI('error', '❌ Nhập địa chỉ server'); return; }

  updateConnectionUI('loading', '🔄 Đang kiểm tra...');
  try {
    const res = await fetch(`${url}/api/chat/health`, { signal: AbortSignal.timeout(5000) });
    const data = await res.json();
    if (data.ai === 'connected') {
      updateConnectionUI('success', `✅ Kết nối OK — AI: ${data.model || 'Sẵn sàng'}`);
    } else {
      updateConnectionUI('warn', '⚠️ Server OK nhưng AI chưa sẵn sàng');
    }
  } catch (err) {
    updateConnectionUI('error', `❌ Không kết nối được: ${err.message}`);
  }
}

function saveApiUrl() {
  const url = $('#input-api-url')?.value?.trim().replace(/\/+$/, '');
  if (!url) { updateConnectionUI('error', '❌ Nhập địa chỉ server'); return; }
  localStorage.setItem('pcvt_api_url', url);
  API = url;
  closeSettings();
  checkAI();
  loadDashboard();
  toast('Đã lưu kết nối server!', 'success');
}

function updateConnectionUI(type, text) {
  const indicator = $('#conn-indicator');
  const connText = $('#conn-text');
  if (indicator) indicator.textContent = { loading: '🔄', success: '🟢', error: '🔴', warn: '🟡' }[type] || '⚪';
  if (connText) connText.textContent = text;
}

// ── Navigation ──────────────────────────
function showView(name) {
  Object.values(views).forEach(v => v.classList.remove('active'));
  views[name].classList.add('active');
}

// ── Event Listeners ─────────────────────
function setupListeners() {
  // Skill tiles
  document.querySelectorAll('.skill-tile:not(.disabled)').forEach(tile => {
    tile.addEventListener('click', () => {
      if (!API) { openSettings(); toast('Cấu hình server trước khi sử dụng', 'error'); return; }
      openSkillForm(tile.dataset.skill);
    });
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
      </div>`,
    fileLabel: 'File HSDT (ZIP) *', fileHint: 'Upload file ZIP chứa HSDT nhà thầu',
    fileAccept: '.zip,.rar,.7z,.pdf'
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
  renderFileList();
  
  const config = SKILL_FORMS[skillId] || SKILL_FORMS['ppt-master'];
  
  $('#form-icon').textContent = config.icon;
  $('#form-title').textContent = config.title;
  $('#submit-btn').textContent = config.btnText;
  
  // Render dynamic fields
  const body = $('#form-body');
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
  
  // Re-bind file upload listeners
  const dropZone = $('#drop-zone');
  const fileInput = $('#file-input');
  dropZone.addEventListener('click', () => fileInput.click());
  dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('dragover'); });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
  dropZone.addEventListener('drop', e => { e.preventDefault(); dropZone.classList.remove('dragover'); handleFiles(e.dataTransfer.files); });
  fileInput.addEventListener('change', () => handleFiles(fileInput.files));
  
  showView('form');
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

  // Build params theo skill
  let params = { name, notes: ($('#input-notes') || {}).value || '' };
  
  if (currentSkill === 'ppt-master') {
    params.format = ($('#input-format') || {}).value || 'ppt169';
    params.style = ($('#input-style') || {}).value || 'government';
  } else if (currentSkill === 'audit-xet-thau') {
    params.packageName = name;
    params.packageType = ($('#input-packageType') || {}).value || 'auto';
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

  try {
    const res = await fetch(`${API}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        skillId: currentSkill,
        params,
        fileNames: uploadedFiles.map(f => f.serverName)
      })
    });

    const data = await res.json();
    if (data.ok) {
      currentTaskId = data.taskId;
      showView('progress');
      startPolling();
    } else {
      toast(data.error || 'Lỗi tạo tác vụ', 'error');
    }
  } catch (err) {
    toast(`Lỗi: ${err.message}`, 'error');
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
