// Keep text readable without JavaScript. Only animate the first time it enters view.
(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    if (reduced.matches || !Element.prototype.animate || !window.IntersectionObserver) return;

    const running = new Set();
    function play(el, frames, delay, duration) {
        const effect = el.animate(frames, {
            delay, duration, easing: 'cubic-bezier(.2,.74,.24,1)', fill: 'backwards'
        });
        running.add(effect);
        effect.onfinish = effect.oncancel = () => running.delete(effect);
        return effect;
    }

    const title = document.getElementById('heroTitle');
    if (title && title.textContent === 'DeepVerify') {
        const text = title.textContent;
        const word = document.createElement('span');
        word.style.whiteSpace = 'nowrap';
        word.setAttribute('aria-hidden', 'true');
        title.setAttribute('aria-label', text);
        const letters = Array.from(text, (character, i) => {
            const letter = document.createElement('span');
            letter.style.display = 'inline-block';
            letter.textContent = character;
            word.append(letter);
            return play(letter, [
                {opacity: 0, transform: 'perspective(500px) translateY(.19em) rotateX(-38deg)', filter: 'blur(5px)'},
                {opacity: 1, transform: 'perspective(500px) translateY(0) rotateX(0deg)', filter: 'blur(0px)'}
            ], 50 + 48 * i, 560);
        });
        title.replaceChildren(word);
        Promise.allSettled(letters.map(a => a.finished)).then(() => {
            if (word.parentNode === title) {
                title.textContent = text;
                title.removeAttribute('aria-label');
            }
        });
    }

    const selector = [
        'h1:not(#heroTitle)','h2','h3','h4','p','summary','legend','label',
        '.nav-logo','.nav-links a','.nav-cta','.dv-locale','.nav-item','.dv-nav a',
        '.brand','.hero-ctas','.section-number','.stat-number','.stat-label',
        '.step-number','.tool-index','.testimonial-text','.author-info',
        '.footer-logo','.footer-links a','.footer-copyright','.cta .btn-primary',
        '.cta .btn-secondary','.card-title','.action-title','.page-title',
        'header a','footer a','form button[type=submit]','#submit','#tabs','.guest'
    ].join(',');
    const sequence = { 'hero-subtitle':480, 'hero-desc':620, 'hero-ctas':740 };
    const seen = new WeakSet();
    const observer = new IntersectionObserver(entries => {
        let order = 0;
        for (const {target:el, isIntersecting} of entries) {
            if (!isIntersecting) continue;
            observer.unobserve(el);
            if (reduced.matches || el.matches(':focus-within') || !el.textContent.trim()) continue;
            const hero = Object.keys(sequence).find(name => el.classList.contains(name));
            const delay = hero ? sequence[hero] : Math.min(order++, 6) * 44;
            play(el, [
                {opacity:0, translate:'0 10px'},
                {opacity:1, translate:'0 0'}
            ], delay, hero ? 560 : 420);
        }
    }, {threshold:0});
    function watch(el) {
        if (seen.has(el) || el.parentElement?.closest(selector) ||
            el.closest('[aria-live],[role=alert],[role=status],dialog,table,pre,[contenteditable=true]')) return;
        seen.add(el);
        observer.observe(el);
    }
    document.querySelectorAll(selector).forEach(watch);
    const additions = new MutationObserver(records => {
        for (const record of records) for (const node of record.addedNodes) {
            if (node.nodeType !== 1) continue;
            if (node.matches(selector)) watch(node);
            node.querySelectorAll(selector).forEach(watch);
        }
    });
    additions.observe(document.body,{subtree:true,childList:true});
    reduced.addEventListener('change', () => {
        if (!reduced.matches) return;
        additions.disconnect();
        observer.disconnect();
        for (const effect of running) effect.cancel();
    });
})();
