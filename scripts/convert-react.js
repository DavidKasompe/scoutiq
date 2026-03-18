const fs = require('fs');
const crypto = require('crypto');

const inputFile = './LandingPage_Implementation/InlinecssAndHtml-Example';
const outputJsxFile = './app/page.tsx';
const outputCssFile = './app/landing.module.css';

let html = fs.readFileSync(inputFile, 'utf-8');

// 1. Text Replacements
html = html.replace(/Fey/g, 'Tansa');
html = html.replace(/Netflix earnings/g, 'Stripe pricing models');
html = html.replace(/Earnings,\s*<br[^>]*>\s*at the speed of now./g, 'Competitive Intelligence,<br/> at the speed of now.');
html = html.replace(/Earnings,\s*<br[^>]*>\s*at the speed of <span[^>]*>now<\/span>./g, 'Competitive Intelligence,<br/> at the speed of <span>now</span>.');

// 2. CSS Extraction
const styleMap = new Map();
let cssContent = '';

html = html.replace(/style="([^"]*)"/g, (match, cssText) => {
    if (!cssText.trim()) return '';
    const hash = crypto.createHash('md5').update(cssText).digest('hex').substring(0, 8);
    const className = `tansa-${hash}`;
    
    if (!styleMap.has(hash)) {
        styleMap.set(hash, cssText);
        cssContent += `.${className} {\n  ${cssText.split(';').map(s => s.trim()).filter(Boolean).join(';\n  ')};\n}\n\n`;
    }
    return `className={styles['${className}']}`;
});

// 3. Convert class="..." -> className="..." merging with styles if present
html = html.replace(/class="([^"]*)"/g, 'className="$1"');

// Merge overlapping classNames
html = html.replace(/className="([^"]+)"\s+className=\{styles\['([^']+)'\]\}/g, "className={`$1 ${styles['$2']}`}");

// 4. Convert specific attributes to React CamelCase equivalents
const attrMap = {
    'class=': 'className=',
    'tabindex=': 'tabIndex=',
    'srcset=': 'srcSet=',
    'fill-rule=': 'fillRule=',
    'clip-rule=': 'clipRule=',
    'stroke-width=': 'strokeWidth=',
    'stroke-linecap=': 'strokeLinecap=',
    'stroke-linejoin=': 'strokeLinejoin=',
    'color-interpolation-filters=': 'colorInterpolationFilters=',
    'stop-color=': 'stopColor=',
    'stop-opacity=': 'stopOpacity=',
    'clip-path=': 'clipPath=',
    'fill-opacity=': 'fillOpacity=',
    'backgroundopacity=': 'data-backgroundopacity=',
    'gradient=': 'data-gradient=',
    'maxScale=': 'data-maxscale=',
    'animationDuration=': 'data-animationduration=',
    'color=': 'data-color=',
    ' autoplay="autoplay"': ' autoPlay',
    'playsinline=': 'playsInline='
};

Object.entries(attrMap).forEach(([htmlAttr, reactAttr]) => {
    // case insensitive match for attributes
    const regex = new RegExp(htmlAttr, 'gi');
    html = html.replace(regex, reactAttr);
});

// 5. Close void elements safely
const voidTags = ['img', 'br', 'input', 'hr', 'source', 'path', 'stop', 'image'];
voidTags.forEach(tag => {
    // Replace <tag ...> with <tag ... /> if not already closed
    const regex = new RegExp(`<${tag}\\b([^>]*?)(?<!\\/)>`, 'gi');
    html = html.replace(regex, `<${tag}$1 />`);
    
    // Also remove explicit closing tags </tag> which cause TS JSX errors
    const closeRegex = new RegExp(`</${tag}>`, 'gi');
    html = html.replace(closeRegex, '');
});

// Strip out invalid HTML tags for React Next.js
html = html.replace(/<next-route-announcer>[\s\S]*?<\/next-route-announcer>/g, '');
html = html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
html = html.replace(/<html>/gi, '');
html = html.replace(/<\/html>/gi, '');
html = html.replace(/<head>.*?<\/head>/gi, '');
html = html.replace(/<body([^>]*)>/gi, '<div$1>');
html = html.replace(/<\/body>/gi, '</div>');

// Remove remaining HTML comments
html = html.replace(/<!--[\s\S]*?-->/g, '');

const componentWrapper = `import React from 'react';
import styles from './landing.module.css';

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

console.log('Conversion successful. Wrote to app/page.tsx and app/landing.module.css');
