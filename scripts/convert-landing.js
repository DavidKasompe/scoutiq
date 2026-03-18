const fs = require('fs');
const crypto = require('crypto');

const inputFile = './LandingPage_Implementation/InlinecssAndHtml-Example';
const outputJsxFile = './app/page.tsx';
const outputCssFile = './app/landing.module.css';

let html = fs.readFileSync(inputFile, 'utf-8');

// 1. Text Replacements (Fey -> Tansa, Earnings -> Competitive Intelligence)
html = html.replace(/Fey/g, 'Tansa');
html = html.replace(/Netflix earnings/g, 'Stripe pricing models');
html = html.replace(/Earnings,\s*<br[^>]*>\s*at the speed of now./g, 'Competitive Intelligence,<br/> at the speed of now.');
html = html.replace(/Earnings,\s*<br[^>]*>\s*at the speed of <span[^>]*>now<\/span>./g, 'Competitive Intelligence,<br/> at the speed of <span>now</span>.');

// 2. Extract inline styles to CSS classes
const styleMap = new Map();
let cssContent = '';

html = html.replace(/style="([^"]*)"/g, (match, cssText) => {
    // skip empty styles
    if (!cssText.trim()) return '';
    
    // Hash the css string to create a unique classname
    const hash = crypto.createHash('md5').update(cssText).digest('hex').substring(0, 8);
    const className = `cls-${hash}`;
    
    if (!styleMap.has(hash)) {
        styleMap.set(hash, cssText);
        cssContent += `.${className} {\n  ${cssText.split(';').map(s => s.trim()).filter(Boolean).join(';\n  ')};\n}\n\n`;
    }
    return `className={styles['${className}']}`;
});

// 3. Convert class="..." that already exist
html = html.replace(/class="([^"]*)"/g, 'className="$1"');

// Handle if an element now has multiple classNames (one from html class, one from style)
// e.g. className="something" className={styles['cls-xxx']}
html = html.replace(/className="([^"]+)"\s+className=\{styles\['([^']+)'\]\}/g, "className={`$1 ${styles['$2']}`}");

// 4. Convert SVG kebab-case to camelCase
const svgAttrs = [
    'fill-rule', 'clip-rule', 'stroke-width', 'stroke-linecap', 'stroke-linejoin',
    'color-interpolation-filters', 'stop-color', 'stop-opacity', 'clip-path'
];
svgAttrs.forEach(attr => {
    const camel = attr.replace(/-([a-z])/g, g => g[1].toUpperCase());
    const regex = new RegExp(`${attr}="`, 'g');
    html = html.replace(regex, `${camel}="`);
});

// 5. Autoclose unclosed tags (img, br, input, hr, source, path, defs, feFlood, feBlend, feColorMatrix, feOffset, feGaussianBlur, feComposite, stop, image)
const unclosedTags = ['img', 'br', 'input', 'hr', 'source'];
unclosedTags.forEach(tag => {
    const regex = new RegExp(`<${tag}\\b([^>]*?)(?<!\\/)>`, 'g');
    html = html.replace(regex, `<${tag}$1 />`);
});

// Fix specific SVG tags that might not be closed properly in HTML
const svgTags = ['path', 'feFlood', 'feBlend', 'feColorMatrix', 'feOffset', 'feGaussianBlur', 'feComposite', 'stop', 'image'];
svgTags.forEach(tag => {
    const regex = new RegExp(`<${tag}\\b([^>]*?)(?<!\\/)>`, 'g');
    html = html.replace(regex, `<${tag}$1 />`);
});

// Fix custom Next.js issues (e.g. escaping unescaped chars, etc) is hard via Regex.
// So we just wrap the body in a React Component.

const componentWrapper = `import React from 'react';
import styles from './landing.module.css';
import Image from 'next/image';
import Link from 'next/link';

export default function LandingPage() {
  return (
    <>
${html}
    </>
  );
}
`;

fs.writeFileSync(outputJsxFile, componentWrapper);
fs.writeFileSync(outputCssFile, cssContent);

console.log('Conversion successful. Wrote to src/app/page.tsx and src/app/landing.module.css');
