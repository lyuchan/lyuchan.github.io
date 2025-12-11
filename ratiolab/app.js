class ImageProcessor {
    constructor() {
        this.canvas = document.getElementById('previewCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.originalImage = null;
        this.currentMode = 'fill';
        this.targetWidth = 1920;
        this.targetHeight = 1080;
        this.lockedRatio = null;
        
        this.initializeElements();
        this.attachEventListeners();
    }

    initializeElements() {
        // DOM 元素
        this.fileInput = document.getElementById('fileInput');
        this.uploadArea = document.getElementById('uploadArea');
        this.imageInfo = document.getElementById('imageInfo');
        this.originalSize = document.getElementById('originalSize');
        this.canvasInfo = document.getElementById('canvasInfo');
        
        // 尺寸控制
        this.ratioButtons = document.querySelectorAll('.ratio-btn');
        this.customWidth = document.getElementById('customWidth');
        this.customHeight = document.getElementById('customHeight');
        this.lockRatio = document.getElementById('lockRatio');
        
        // 模式控制
        this.modeButtons = document.querySelectorAll('.mode-btn');
        this.advancedOptions = document.getElementById('advancedOptions');
        this.colorPickerGroup = document.getElementById('colorPickerGroup');
        this.blurControlGroup = document.getElementById('blurControlGroup');
        this.bgColor = document.getElementById('bgColor');
        this.bgColorText = document.getElementById('bgColorText');
        this.blurIntensity = document.getElementById('blurIntensity');
        this.blurValue = document.getElementById('blurValue');
        
        // 下載
        this.downloadBtn = document.getElementById('downloadBtn');
        this.exportFormat = document.getElementById('exportFormat');
    }

    attachEventListeners() {
        // 檔案上傳
        this.uploadArea.addEventListener('click', () => this.fileInput.click());
        this.fileInput.addEventListener('change', (e) => this.handleFileSelect(e));
        
        // 拖放
        this.uploadArea.addEventListener('dragover', (e) => {
            e.preventDefault();
            this.uploadArea.classList.add('dragover');
        });
        
        this.uploadArea.addEventListener('dragleave', () => {
            this.uploadArea.classList.remove('dragover');
        });
        
        this.uploadArea.addEventListener('drop', (e) => {
            e.preventDefault();
            this.uploadArea.classList.remove('dragover');
            const files = e.dataTransfer.files;
            if (files.length > 0 && files[0].type.startsWith('image/')) {
                this.loadImage(files[0]);
            }
        });
        
        // 比例按鈕
        this.ratioButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                this.ratioButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                const ratio = btn.dataset.ratio;
                this.setRatio(ratio);
            });
        });
        
        // 自訂尺寸
        this.customWidth.addEventListener('input', () => this.handleCustomDimension('width'));
        this.customHeight.addEventListener('input', () => this.handleCustomDimension('height'));
        this.lockRatio.addEventListener('change', () => {
            if (this.lockRatio.checked && this.originalImage) {
                this.lockedRatio = this.originalImage.width / this.originalImage.height;
            } else {
                this.lockedRatio = null;
            }
        });
        
        // 模式按鈕
        this.modeButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                this.modeButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.currentMode = btn.dataset.mode;
                this.updateAdvancedOptions();
                this.processImage();
            });
        });
        
        // 進階選項
        this.bgColor.addEventListener('input', () => {
            this.bgColorText.value = this.bgColor.value;
            this.processImage();
        });
        
        this.bgColorText.addEventListener('input', () => {
            if (/^#[0-9A-F]{6}$/i.test(this.bgColorText.value)) {
                this.bgColor.value = this.bgColorText.value;
                this.processImage();
            }
        });
        
        this.blurIntensity.addEventListener('input', () => {
            this.blurValue.textContent = this.blurIntensity.value;
            this.processImage();
        });
        
        // 下載
        this.downloadBtn.addEventListener('click', () => this.exportImage());
    }

    handleFileSelect(e) {
        const file = e.target.files[0];
        if (file && file.type.startsWith('image/')) {
            this.loadImage(file);
        }
    }

    loadImage(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                this.originalImage = img;
                this.imageInfo.style.display = 'block';
                this.originalSize.textContent = `原始尺寸: ${img.width} × ${img.height} px`;
                
                // 初始化鎖定比例
                if (this.lockRatio.checked) {
                    this.lockedRatio = img.width / img.height;
                }
                
                // 設定預設尺寸為原始尺寸
                this.targetWidth = img.width;
                this.targetHeight = img.height;
                this.customWidth.value = img.width;
                this.customHeight.value = img.height;
                
                this.downloadBtn.disabled = false;
                this.processImage();
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    }

    setRatio(ratio) {
        const [w, h] = ratio.split(':').map(Number);
        const aspectRatio = w / h;
        
        if (this.originalImage) {
            const imgAspectRatio = this.originalImage.width / this.originalImage.height;
            
            if (imgAspectRatio > aspectRatio) {
                // 圖片較寬，以高度為基準
                this.targetHeight = Math.min(this.originalImage.height, 1080);
                this.targetWidth = Math.round(this.targetHeight * aspectRatio);
            } else {
                // 圖片較高，以寬度為基準
                this.targetWidth = Math.min(this.originalImage.width, 1920);
                this.targetHeight = Math.round(this.targetWidth / aspectRatio);
            }
        } else {
            // 沒有圖片時使用預設尺寸
            this.targetWidth = 1920;
            this.targetHeight = 1080;
            if (ratio === '16:9') {
                this.targetWidth = 1920;
                this.targetHeight = 1080;
            } else if (ratio === '9:16') {
                this.targetWidth = 1080;
                this.targetHeight = 1920;
            } else if (ratio === '1:1') {
                this.targetWidth = 1080;
                this.targetHeight = 1080;
            } else if (ratio === '4:3') {
                this.targetWidth = 1920;
                this.targetHeight = 1440;
            } else if (ratio === '3:4') {
                this.targetWidth = 1080;
                this.targetHeight = 1440;
            } else if (ratio === '21:9') {
                this.targetWidth = 2560;
                this.targetHeight = 1080;
            }
        }
        
        this.customWidth.value = this.targetWidth;
        this.customHeight.value = this.targetHeight;
        this.processImage();
    }

    handleCustomDimension(type) {
        const value = parseInt(type === 'width' ? this.customWidth.value : this.customHeight.value);
        if (isNaN(value) || value < 1) return;
        
        if (type === 'width') {
            this.targetWidth = value;
            if (this.lockRatio && this.lockedRatio) {
                this.targetHeight = Math.round(value / this.lockedRatio);
                this.customHeight.value = this.targetHeight;
            }
        } else {
            this.targetHeight = value;
            if (this.lockRatio && this.lockedRatio) {
                this.targetWidth = Math.round(value * this.lockedRatio);
                this.customWidth.value = this.targetWidth;
            }
        }
        
        // 取消預設比例按鈕的選中狀態
        this.ratioButtons.forEach(btn => btn.classList.remove('active'));
        
        this.processImage();
    }

    updateAdvancedOptions() {
        if (this.currentMode === 'solid') {
            this.advancedOptions.style.display = 'block';
            this.colorPickerGroup.style.display = 'flex';
            this.blurControlGroup.style.display = 'none';
        } else if (this.currentMode === 'blur') {
            this.advancedOptions.style.display = 'block';
            this.colorPickerGroup.style.display = 'none';
            this.blurControlGroup.style.display = 'flex';
        } else {
            this.advancedOptions.style.display = 'none';
        }
    }

    processImage() {
        if (!this.originalImage) return;
        
        // 設定 canvas 尺寸
        this.canvas.width = this.targetWidth;
        this.canvas.height = this.targetHeight;
        
        // 清除 canvas
        this.ctx.clearRect(0, 0, this.targetWidth, this.targetHeight);
        
        // 根據模式處理圖片
        switch (this.currentMode) {
            case 'fill':
                this.drawFill();
                break;
            case 'blur':
                this.drawBlurBackground();
                break;
            case 'solid':
                this.drawSolidBackground();
                break;
        }
        
        // 更新 canvas 資訊
        this.canvasInfo.textContent = `輸出尺寸: ${this.targetWidth} × ${this.targetHeight} px`;
    }

    drawFill() {
        // 填滿模式：圖片縮放填滿整個畫布，可能裁切部分內容
        const imgAspectRatio = this.originalImage.width / this.originalImage.height;
        const canvasAspectRatio = this.targetWidth / this.targetHeight;
        
        let drawWidth, drawHeight, drawX, drawY;
        
        if (imgAspectRatio > canvasAspectRatio) {
            // 圖片較寬，以高度為基準
            drawHeight = this.targetHeight;
            drawWidth = drawHeight * imgAspectRatio;
            drawX = (this.targetWidth - drawWidth) / 2;
            drawY = 0;
        } else {
            // 圖片較高，以寬度為基準
            drawWidth = this.targetWidth;
            drawHeight = drawWidth / imgAspectRatio;
            drawX = 0;
            drawY = (this.targetHeight - drawHeight) / 2;
        }
        
        this.ctx.drawImage(this.originalImage, drawX, drawY, drawWidth, drawHeight);
    }

    drawBlurBackground() {
        // 霧化背景模式：背景是同一張圖片拉伸填滿後模糊，前景圖片完整顯示
        const blurRadius = parseInt(this.blurIntensity.value);
        
        // 先繪製拉伸填滿的背景圖片
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = this.targetWidth;
        tempCanvas.height = this.targetHeight;
        const tempCtx = tempCanvas.getContext('2d');
        
        // 拉伸填滿整個畫布
        tempCtx.drawImage(this.originalImage, 0, 0, this.targetWidth, this.targetHeight);
        
        // 應用模糊效果並繪製到主 canvas
        this.ctx.filter = `blur(${blurRadius}px)`;
        this.ctx.drawImage(tempCanvas, 0, 0);
        this.ctx.filter = 'none';
        
        // 繪製前景圖片（完整顯示，fit 模式）
        const imgAspectRatio = this.originalImage.width / this.originalImage.height;
        const canvasAspectRatio = this.targetWidth / this.targetHeight;
        
        let drawWidth, drawHeight, drawX, drawY;
        
        if (imgAspectRatio > canvasAspectRatio) {
            // 圖片較寬，以寬度為基準
            drawWidth = this.targetWidth;
            drawHeight = drawWidth / imgAspectRatio;
            drawX = 0;
            drawY = (this.targetHeight - drawHeight) / 2;
        } else {
            // 圖片較高，以高度為基準
            drawHeight = this.targetHeight;
            drawWidth = drawHeight * imgAspectRatio;
            drawX = (this.targetWidth - drawWidth) / 2;
            drawY = 0;
        }
        
        this.ctx.drawImage(this.originalImage, drawX, drawY, drawWidth, drawHeight);
    }

    drawSolidBackground() {
        // 特定背景顏色模式：圖片縮放後，空白區域填充指定顏色
        const bgColor = this.bgColor.value;
        
        // 填充背景顏色
        this.ctx.fillStyle = bgColor;
        this.ctx.fillRect(0, 0, this.targetWidth, this.targetHeight);
        
        // 繪製圖片（使用 fit 模式的邏輯）
        const imgAspectRatio = this.originalImage.width / this.originalImage.height;
        const canvasAspectRatio = this.targetWidth / this.targetHeight;
        
        let drawWidth, drawHeight, drawX, drawY;
        
        if (imgAspectRatio > canvasAspectRatio) {
            drawWidth = this.targetWidth;
            drawHeight = drawWidth / imgAspectRatio;
            drawX = 0;
            drawY = (this.targetHeight - drawHeight) / 2;
        } else {
            drawHeight = this.targetHeight;
            drawWidth = drawHeight * imgAspectRatio;
            drawX = (this.targetWidth - drawWidth) / 2;
            drawY = 0;
        }
        
        this.ctx.drawImage(this.originalImage, drawX, drawY, drawWidth, drawHeight);
    }

    exportImage() {
        if (!this.originalImage) return;
        
        const format = this.exportFormat.value;
        const mimeType = format === 'jpg' ? 'image/jpeg' : 'image/png';
        const quality = format === 'jpg' ? 0.92 : undefined;
        
        this.canvas.toBlob((blob) => {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `image.${format}`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }, mimeType, quality);
    }
}

// 初始化應用
document.addEventListener('DOMContentLoaded', () => {
    new ImageProcessor();
});

