(() => {
  const motionApi = window.motion || window.MotionOne || {};
  const animate = motionApi.animate;
  const stagger = motionApi.stagger;

  function runEntrance() {
    // Fallback: never keep the page invisible if animations don't run.
    document.body.style.opacity = '1';
    if (!animate) return;
    animate('body', { opacity: [0, 1] }, { duration: 0.4, easing: 'ease-out' });
    const items = document.querySelectorAll('[data-animate="slide-up"]');
    const delay = stagger ? stagger(0.08) : 0;
    animate(items, { opacity: [0, 1], y: [16, 0] }, { duration: 0.4, delay, easing: 'ease-out' });
    animate('[data-animate="fade"]', { opacity: [0, 1], y: [8, 0] }, { duration: 0.35, easing: 'ease-out' });
  }

  function qs(id) {
    return document.getElementById(id);
  }

  function setStatus(state, label) {
    const badge = qs('statusBadge');
    const text = qs('statusText');
    if (!badge || !text) return;

    badge.classList.remove('is-loading', 'is-success', 'is-error');
    if (state === 'loading') badge.classList.add('is-loading');
    if (state === 'success') badge.classList.add('is-success');
    if (state === 'error') badge.classList.add('is-error');
    text.textContent = label;
  }

  function setLoading(loading) {
    const btn = qs('generateBtn');
    const label = qs('generateLabel');
    const spinner = qs('generateSpinner');
    const urlInput = qs('urlInput');
    const hover = qs('captureHover');
    const scroll = qs('captureScroll');

    if (btn) btn.disabled = loading;
    if (label) label.style.display = loading ? 'none' : 'inline';
    if (spinner) spinner.style.display = loading ? 'inline-block' : 'none';
    if (urlInput) urlInput.disabled = loading;
    if (hover) hover.disabled = loading;
    if (scroll) scroll.disabled = loading;
  }

  function showError(message) {
    const p = qs('errorMsg');
    if (!p) return;
    if (!message) {
      p.textContent = '';
      p.style.display = 'none';
      return;
    }
    p.textContent = message;
    p.style.display = 'block';
  }

  function revealResults(summary) {
    const results = qs('results');
    if (!results) return;
    results.style.display = 'block';

    qs('statElements').textContent = String(summary?.elementsCaptured ?? '-');
    qs('statComponents').textContent = String(summary?.componentsDetected ?? '-');
    qs('statHover').textContent = String(summary?.hoverStates ?? '-');
    qs('statScroll').textContent = String(summary?.scrollEffects ?? '-');
    qs('pillViewports').textContent = (summary?.viewports || []).join(' · ');
    qs('pillUrl').textContent = summary?.sourceUrl || '';

    if (animate) {
      const stats = results.querySelectorAll('.stat');
      const delay = stagger ? stagger(0.06) : 0;
      animate(stats, { opacity: [0, 1], y: [12, 0] }, { duration: 0.35, delay, easing: 'ease-out' });
    }
  }

  async function downloadBundle(bundleUrl) {
    const res = await fetch(bundleUrl);
    if (!res.ok) {
      throw new Error(`Download failed (${res.status})`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ui-blueprint-bundle.zip';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  document.addEventListener('DOMContentLoaded', () => {
    runEntrance();

    const urlInput = qs('urlInput');
    const hover = qs('captureHover');
    const scroll = qs('captureScroll');
    const generateBtn = qs('generateBtn');
    const downloadBtn = qs('downloadBtn');
    const results = qs('results');

    let latestBundleUrl = null;

    const updateGenerateEnabled = () => {
      const val = (urlInput?.value || '').trim();
      if (generateBtn) generateBtn.disabled = !val;
    };

    if (urlInput) {
      urlInput.addEventListener('input', updateGenerateEnabled);
    }
    updateGenerateEnabled();

    if (downloadBtn) {
      downloadBtn.addEventListener('click', () => {
        if (!latestBundleUrl) return;
        downloadBundle(latestBundleUrl).catch((err) => {
          console.error(err);
          showError(err?.message || 'Download failed');
          setStatus('error', 'Error');
        });
      });
    }

    if (generateBtn) {
      generateBtn.addEventListener('click', async () => {
        const url = (urlInput?.value || '').trim();
        if (!url) return;

        showError('');
        if (results) results.style.display = 'none';
        if (downloadBtn) downloadBtn.disabled = true;
        latestBundleUrl = null;

        setLoading(true);
        setStatus('loading', 'Capturing...');

        try {
          const res = await fetch('/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              url,
              captureHover: Boolean(hover?.checked),
              captureScroll: Boolean(scroll?.checked),
            }),
          });

          let data = null;
          try {
            data = await res.json();
          } catch {
            // ignore
          }

          if (!res.ok || !data?.success) {
            const base = data?.error || `Request failed (${res.status})`;
            const details = data?.details;
            const detailText =
              typeof details === 'string'
                ? details
                : details
                  ? JSON.stringify(details)
                  : '';

            const message = detailText ? `${base}: ${detailText}` : base;
            throw new Error(message || 'Failed to generate blueprint');
          }

          latestBundleUrl = data.bundleUrl;
          if (downloadBtn) downloadBtn.disabled = false;
          revealResults(data.summary);
          setStatus('success', 'Done');
        } catch (err) {
          console.error(err);
          showError(err?.message || 'Unexpected error');
          setStatus('error', 'Error');
        } finally {
          setLoading(false);
          updateGenerateEnabled();
        }
      });
    }
  });
})();
