/* ============================================================
   CaptionCraft — Frontend Logic
   ============================================================ */

const uploadZone    = document.getElementById('uploadZone');
const fileInput     = document.getElementById('fileInput');
const browseBtn     = document.getElementById('browseBtn');
const previewContainer = document.getElementById('previewContainer');
const previewImg    = document.getElementById('previewImg');
const previewLabel  = document.getElementById('previewLabel');
const removeBtn     = document.getElementById('removeBtn');
const generateBtn   = document.getElementById('generateBtn');
const outputSection = document.getElementById('outputSection');
const outputText    = document.getElementById('outputText');
const rawText       = document.getElementById('rawText');
const copyBtn       = document.getElementById('copyBtn');
const regenerateBtn = document.getElementById('regenerateBtn');
const newBtn        = document.getElementById('newBtn');
const loadingOverlay= document.getElementById('loadingOverlay');
const loadingStep   = document.getElementById('loadingStep');
const errorToast    = document.getElementById('errorToast');
const errorMsg      = document.getElementById('errorMsg');
const customPrompt  = document.getElementById('customPrompt');
const pills         = document.querySelectorAll('.pill');

let currentFile = null;
let selectedStyle = '';

const LOADING_STEPS = [
  'Analyzing image…',
  'Running BLIP vision model…',
  'Crafting your caption…',
  'Almost done…'
];

// ── Drag & Drop ──────────────────────────────────────────────
uploadZone.addEventListener('dragover', e => {
  e.preventDefault();
  uploadZone.classList.add('dragover');
});

uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('dragover'));

uploadZone.addEventListener('drop', e => {
  e.preventDefault();
  uploadZone.classList.remove('dragover');
  const file = e.dataTransfer.files[0];
  if (file && file.type.startsWith('image/')) setFile(file);
  else showError('Please drop a valid image file.');
});

uploadZone.addEventListener('click', e => {
  if (e.target === browseBtn || browseBtn.contains(e.target)) return;
  fileInput.click();
});

browseBtn.addEventListener('click', e => {
  e.stopPropagation();
  fileInput.click();
});

fileInput.addEventListener('change', () => {
  if (fileInput.files[0]) setFile(fileInput.files[0]);
});

function setFile(file) {
  currentFile = file;
  const url = URL.createObjectURL(file);
  previewImg.src = url;
  previewLabel.textContent = `${file.name} · ${formatBytes(file.size)}`;
  uploadZone.style.display = 'none';
  previewContainer.style.display = 'block';
  outputSection.style.display = 'none';
  generateBtn.disabled = false;
}

function formatBytes(b) {
  return b < 1024 * 1024 ? `${(b/1024).toFixed(1)} KB` : `${(b/1024/1024).toFixed(1)} MB`;
}

removeBtn.addEventListener('click', resetImage);

function resetImage() {
  currentFile = null;
  fileInput.value = '';
  previewImg.src = '';
  previewContainer.style.display = 'none';
  uploadZone.style.display = 'block';
  generateBtn.disabled = true;
  outputSection.style.display = 'none';
}

// ── Style Pills ──────────────────────────────────────────────
pills.forEach(pill => {
  pill.addEventListener('click', () => {
    pills.forEach(p => p.classList.remove('active'));
    pill.classList.add('active');
    selectedStyle = pill.dataset.style;
  });
});

// Select "Auto" by default
pills[0].classList.add('active');

// ── Generate ─────────────────────────────────────────────────
generateBtn.addEventListener('click', generate);
regenerateBtn.addEventListener('click', generate);

async function generate() {
  if (!currentFile) return;

  showLoading();

  const formData = new FormData();
  formData.append('image', currentFile);
  formData.append('style', selectedStyle);
  formData.append('custom_prompt', customPrompt.value.trim());

  // Cycle loading messages
  let stepIndex = 0;
  const stepInterval = setInterval(() => {
    stepIndex = (stepIndex + 1) % LOADING_STEPS.length;
    loadingStep.textContent = LOADING_STEPS[stepIndex];
  }, 1800);

  try {
    const res = await fetch('/generate', {
      method: 'POST',
      body: formData
    });

    const data = await res.json();

    if (!res.ok) throw new Error(data.error || 'Something went wrong.');

    outputText.textContent = data.caption;
    rawText.textContent = data.raw_caption;

    outputSection.style.display = 'block';
    outputSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

  } catch (err) {
    showError(err.message);
  } finally {
    clearInterval(stepInterval);
    hideLoading();
  }
}

// ── Copy ─────────────────────────────────────────────────────
copyBtn.addEventListener('click', async () => {
  const text = outputText.textContent;
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    copyBtn.classList.add('copied');
    copyBtn.textContent = '✓ Copied!';
    setTimeout(() => {
      copyBtn.classList.remove('copied');
      copyBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none">
        <rect x="5" y="5" width="9" height="9" rx="1.5" stroke="currentColor" stroke-width="1.5"/>
        <path d="M11 5V3.5A1.5 1.5 0 009.5 2h-6A1.5 1.5 0 002 3.5v6A1.5 1.5 0 003.5 11H5" stroke="currentColor" stroke-width="1.5"/>
      </svg> Copy`;
    }, 2000);
  } catch {
    showError('Could not copy to clipboard.');
  }
});

// ── New Image ────────────────────────────────────────────────
newBtn.addEventListener('click', () => {
  resetImage();
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

// ── Loading ──────────────────────────────────────────────────
function showLoading() {
  loadingStep.textContent = LOADING_STEPS[0];
  loadingOverlay.style.display = 'flex';
}

function hideLoading() {
  loadingOverlay.style.display = 'none';
}

// ── Error ─────────────────────────────────────────────────────
function showError(msg) {
  errorMsg.textContent = msg;
  errorToast.style.display = 'flex';
  setTimeout(hideError, 6000);
}

function hideError() {
  errorToast.style.display = 'none';
}