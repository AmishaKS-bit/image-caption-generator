import os
import base64
import io
from flask import Flask, render_template, request, jsonify
from PIL import Image
import torch
from transformers import BlipProcessor, BlipForConditionalGeneration

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024  # 16MB max
ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif', 'webp'}

# Load BLIP model once at startup
print("Loading BLIP model...")
processor = BlipProcessor.from_pretrained("Salesforce/blip-image-captioning-base")
model = BlipForConditionalGeneration.from_pretrained("Salesforce/blip-image-captioning-base")
device = "cuda" if torch.cuda.is_available() else "cpu"
model = model.to(device)
print(f"Model loaded on {device}")

STYLE_PROMPTS = {
    "linkedin": "a professional, achievement-focused description suitable for LinkedIn",
    "instagram": "a trendy, engaging Instagram caption with relevant hashtags",
    "funny": "a humorous and witty caption that makes people laugh",
    "poetic": "a poetic and artistic description with vivid imagery",
    "minimal": "a clean, minimalist one-line description",
    "news": "a factual, journalistic caption as seen in a news article",
}

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def generate_blip_caption(image: Image.Image, prompt: str = None) -> str:
    """Generate raw caption from BLIP model."""
    if prompt:
        inputs = processor(image, prompt, return_tensors="pt").to(device)
    else:
        inputs = processor(image, return_tensors="pt").to(device)
    
    with torch.no_grad():
        output = model.generate(
            **inputs,
            max_new_tokens=80,
            num_beams=5,
            early_stopping=True
        )
    
    caption = processor.decode(output[0], skip_special_tokens=True)
    return caption

def style_caption_with_claude(raw_caption: str, style: str, custom_prompt: str) -> str:
    """Use Claude API to rewrite the BLIP caption in the desired style."""
    import urllib.request
    import json

    style_description = STYLE_PROMPTS.get(style, "")
    
    system_prompt = "You are a creative caption writer. Given an image description, rewrite it as an engaging caption in the requested style. Be concise, vivid, and authentic to the style."
    
    user_message = f"Image description: {raw_caption}\n\n"
    if style_description:
        user_message += f"Rewrite this as {style_description}."
    if custom_prompt:
        user_message += f"\n\nAdditional context or instructions: {custom_prompt}"
    if not style_description and not custom_prompt:
        user_message += "Write a compelling, engaging caption for this image."
    
    payload = json.dumps({
        "model": "claude-sonnet-4-20250514",
        "max_tokens": 300,
        "system": system_prompt,
        "messages": [{"role": "user", "content": user_message}]
    }).encode()
    
    req = urllib.request.Request(
        "https://api.anthropic.com/v1/messages",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST"
    )
    
    with urllib.request.urlopen(req) as resp:
        data = json.loads(resp.read())
    
    return data["content"][0]["text"].strip()

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/generate', methods=['POST'])
def generate():
    if 'image' not in request.files:
        return jsonify({'error': 'No image provided'}), 400
    
    file = request.files['image']
    if file.filename == '':
        return jsonify({'error': 'No file selected'}), 400
    
    if not allowed_file(file.filename):
        return jsonify({'error': 'File type not allowed. Use PNG, JPG, GIF, or WebP'}), 400
    
    style = request.form.get('style', '')
    custom_prompt = request.form.get('custom_prompt', '')
    
    try:
        image_bytes = file.read()
        image = Image.open(io.BytesIO(image_bytes)).convert('RGB')
        
        # Step 1: BLIP generates raw visual description
        blip_prompt = None
        if custom_prompt and not style:
            blip_prompt = custom_prompt
        
        raw_caption = generate_blip_caption(image, blip_prompt)
        
        # Step 2: Claude refines it based on style/prompt
        final_caption = style_caption_with_claude(raw_caption, style, custom_prompt)
        
        # Encode image for display
        img_b64 = base64.b64encode(image_bytes).decode('utf-8')
        ext = file.filename.rsplit('.', 1)[1].lower()
        mime = 'image/jpeg' if ext in ('jpg', 'jpeg') else f'image/{ext}'
        
        return jsonify({
            'caption': final_caption,
            'raw_caption': raw_caption,
            'image_data': f'data:{mime};base64,{img_b64}'
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    app.run(debug=True, port=5000)