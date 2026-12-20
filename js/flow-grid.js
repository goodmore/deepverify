// Perspective height field. Paint opaque strips from far to near for hidden lines.
(() => {
    const canvas = document.querySelector('.flow-grid');
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');

    let w, h, frame, visible = true, last = 0, phase = 0;

    function render() {
        ctx.clearRect(0, 0, w, h);
        const focal = Math.max(h * .94, w * .52);
        const cameraX = .32 * Math.sin(phase * .45);
        const horizon = h * .105;
        const step = w < 640 ? .245 : .36;
        const far = 24;
        const near = 1.35;
        const cols = Math.ceil((far * w / (2 * focal) + 1) / step);
        const center = cols * 2;
        const count = center * 2 + 1;
        let back = new Float64Array(count);
        let front = new Float64Array(count);
        let backScale;
        ctx.lineJoin = 'round';
        ctx.fillStyle = '#fff';
        for (let row=0; ; row++) {
            const z = far - row * step / 2;
            if (z < near) break;
            const scale = focal / z;
            const span = Math.min(center, Math.ceil((w / (2 * scale) + .4) * 2 / step) + 3);
            const left = center - span, right = center + span;
            const origin = w / 2 - cameraX * scale;
            for (let i=left; i<=right; i++) {
                const x = (i - center) * step / 2;
                const y = .83 * Math.sin(.73*x + .89*z - 1.45*phase)
                        + .58 * Math.cos(1.12*x - .62*z + phase)
                        + .25 * Math.sin(.45*x + 1.56*z - .73*phase);
                front[i] = horizon + (3.35 - y) * scale;
            }
            if (row) {
                const oldOrigin = w / 2 - cameraX * backScale;
                const dx = step * scale / 2, oldDx = step * backScale / 2;
                ctx.beginPath();
                for (let i=left; i<=right; i++)
                    ctx.lineTo(origin + (i-center)*dx, front[i]);
                for (let i=right; i>=left; i--)
                    ctx.lineTo(oldOrigin + (i-center)*oldDx, back[i]);
                ctx.closePath();
                ctx.fill();

                const depth = Math.min(1, (far-z)/14);
                ctx.strokeStyle = 'rgba(28,35,40,' + (.045 + .47*depth*depth) + ')';
                ctx.lineWidth = Math.min(1.15, .48 + 2.1/z);
                ctx.beginPath();
                if (row % 2 === 0) {
                    for (let i=left; i<=right; i++)
                        ctx.lineTo(origin + (i-center)*dx, front[i]);
                }
                for (let i=left + left%2; i<=right; i+=2) {
                    ctx.moveTo(oldOrigin + (i-center)*oldDx, back[i]);
                    ctx.lineTo(origin + (i-center)*dx, front[i]);
                }
                ctx.stroke();
            }
            [front, back] = [back, front];
            backScale = scale;
        }
    }
    function animate(now) {
        if (now - last >= 1000 / 30 - 1) {
            phase += Math.min(65, now - last) * .00042;
            last = now;
            render();
        }
        frame = requestAnimationFrame(animate);
    }
    function refresh() {
        cancelAnimationFrame(frame);
        if (!visible || document.hidden) return;
        w = canvas.clientWidth;
        h = canvas.clientHeight;
        if (!w || !h) return;
        const scale = Math.min(devicePixelRatio || 1, 2);
        canvas.width = Math.round(w * scale);
        canvas.height = Math.round(h * scale);
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        render();
        last = performance.now();
        if (!document.documentElement.classList.contains('quiet') && !motion.matches) frame = requestAnimationFrame(animate);
    }
    new ResizeObserver(refresh).observe(canvas);
    new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        refresh();
    }).observe(canvas);
    motion.addEventListener('change', refresh);
    window.addEventListener('dv-motion', refresh);
    document.addEventListener('visibilitychange', refresh);
    refresh();
})();
