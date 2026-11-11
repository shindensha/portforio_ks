(function () {
	'use strict';

	var allBlocks = Array.prototype.slice.call(
		document.querySelectorAll('.wp-block-suzaku-shaped-cover, .wp-block-suzaku-split-cover'),
	);
	var scrollBlocks = Array.prototype.slice.call(
		document.querySelectorAll('.wp-block-suzaku-shaped-cover[data-scroll-effect="true"]'),
	);
	var animationBlocks = Array.prototype.slice.call(document.querySelectorAll('.has-side-reveal'));
	var panelParallaxBlocks = Array.prototype.slice.call(
		document.querySelectorAll('.wp-block-suzaku-image-text-box[data-panel-parallax="true"]'),
	);
	var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	var animationFrame = null;
	var recoveryTimers = [];
	var activationObservers = [];
	var layoutObserver = null;

	function dividerFor(block, prefix, position) {
		var divider = block.querySelector('.' + prefix + '-shape--' + position);
		if (!divider && position === 'bottom') {
			divider = block.querySelector('.' + prefix + '-shape');
		}
		return divider;
	}

	function detectShape(block, prefix, position, divider) {
		var classPrefix = prefix + '-' + position + '-';
		var shape = 'none';
		Array.prototype.some.call(block.classList, function (className) {
			if (className.indexOf(classPrefix) === 0) {
				shape = className.slice(classPrefix.length);
				return true;
			}
			return false;
		});
		if (shape === 'none' && divider) {
			['wave', 'mountain', 'diagonal'].some(function (candidate) {
				if (divider.classList.contains(prefix + '-shape--' + candidate)) {
					shape = candidate;
					return true;
				}
				return false;
			});
		}
		return shape;
	}

	function dividerDirection(divider) {
		var path = divider && divider.querySelector('path');
		var d = path ? (path.getAttribute('d') || '').replace(/\s/g, '') : '';
		return d.indexOf('M0,0') === 0 ? 'inverse' : 'normal';
	}

	function dividerHeight(block, divider, dataName, cssName, shape) {
		if (shape === 'none') {
			return 0;
		}
		var dataValue = parseFloat(block.getAttribute(dataName));
		if (isFinite(dataValue)) {
			return dataValue;
		}
		var cssValue = parseFloat(window.getComputedStyle(block).getPropertyValue(cssName));
		if (isFinite(cssValue) && cssValue > 0) {
			return cssValue;
		}
		var inlineHeight = divider ? parseFloat(divider.style.height) : NaN;
		return isFinite(inlineHeight) ? inlineHeight : 72;
	}

	function enhanceShape(block) {
		// New markup carries complete, responsive edge masks; preserve its saved settings.
		if (block.classList.contains('has-suzaku-design')) {
			return;
		}
		var isSplit = block.classList.contains('wp-block-suzaku-split-cover');
		var prefix = isSplit ? 'ssc' : 'sbx';
		var topDivider = dividerFor(block, prefix, 'top');
		var bottomDivider = dividerFor(block, prefix, 'bottom');
		var topShape = detectShape(block, prefix, 'top', topDivider);
		var bottomShape = detectShape(block, prefix, 'bottom', bottomDivider);
		if (topShape === 'none' && bottomShape === 'none') {
			return;
		}
		var topHeight = dividerHeight(
			block,
			topDivider,
			'data-top-shape-height',
			'--' + prefix + '-top-shape-height',
			topShape,
		);
		var bottomHeight = dividerHeight(
			block,
			bottomDivider,
			'data-bottom-shape-height',
			'--' + prefix + '-bottom-shape-height',
			bottomShape,
		);
		// Upgrade published 1.12 and earlier blocks without requiring a post resave.
		var variables = window.SuzakuDesign.shapeVariables(
			{
				topShape: topShape,
				topShapeDirection: dividerDirection(topDivider),
				topShapeHeight: topHeight,
				shape: bottomShape,
				shapeDirection: dividerDirection(bottomDivider),
				shapeHeight: bottomHeight,
				shapeResponsive: true,
			},
			prefix,
		);
		Object.keys(variables).forEach(function (name) {
			block.style.setProperty(name, variables[name]);
		});
		block.classList.add('has-suzaku-legacy-shape');
		block.classList.add('uses-' + prefix + '-shape-clip');
	}

	function numericSetting(block, dataName, cssName) {
		var value = parseFloat(block.getAttribute(dataName));
		if (isFinite(value)) {
			return value;
		}
		value = parseFloat(window.getComputedStyle(block).getPropertyValue(cssName));
		return isFinite(value) ? value : 0;
	}

	function dataNumber(block, name, fallback) {
		var raw = block.getAttribute(name);
		var value = raw === null ? NaN : parseFloat(raw);
		return isFinite(value) ? value : fallback;
	}

	function applyManualSpacing() {
		var isMobile = window.innerWidth <= 781;
		allBlocks.forEach(function (block) {
			var isSplit = block.classList.contains('wp-block-suzaku-split-cover');
			var prefix = isSplit ? 'ssc' : 'sbx';
			var manual =
				block.getAttribute('data-manual-spacing') === 'true' ||
				block.classList.contains('has-' + prefix + '-manual-spacing');
			if (!manual) {
				return;
			}
			var spacing = numericSetting(
				block,
				isMobile ? 'data-mobile-spacing' : 'data-desktop-spacing',
				isMobile ? '--' + prefix + '-mobile-spacing' : '--' + prefix + '-desktop-spacing',
			);
			var margin = 'calc(' + spacing + 'px + var(--suzaku-spacing-adjustment, 0px))';
			block.style.setProperty('margin-block-start', margin, 'important');
			block.style.setProperty('margin-top', margin, 'important');
		});
	}

	function updateScrollEffects() {
		var viewportHeight = window.innerHeight || document.documentElement.clientHeight;
		scrollBlocks.forEach(function (block) {
			var rect = block.getBoundingClientRect();
			var startSetting = dataNumber(block, 'data-scroll-start', 0);
			var distancePercent = dataNumber(block, 'data-scroll-distance', 25);
			var triggerRatio = Math.max(0.15, Math.min(0.95, 0.65 - startSetting / 100));
			var triggerLine = viewportHeight * triggerRatio;
			var distance = (Math.min(rect.height, viewportHeight) * distancePercent) / 100;
			var progress = (triggerLine - rect.top) / Math.max(distance, 1);
			var extraBlur;

			progress = Math.max(0, Math.min(1, progress));
			extraBlur = parseFloat(window.getComputedStyle(block).getPropertyValue('--sbx-scroll-blur')) || 0;
			block.style.setProperty('--sbx-progress', progress.toFixed(3));
			block.style.setProperty('--sbx-dynamic-blur', (extraBlur * progress).toFixed(2) + 'px');
			block.style.setProperty('--sbx-bg-scale', (1.02 + 0.03 * progress).toFixed(3));
			block.style.setProperty('--sbx-copy-opacity', (0.06 + 0.94 * progress).toFixed(3));
			block.style.setProperty('--sbx-copy-offset', (38 * (1 - progress)).toFixed(2) + 'px');
			block.classList.add('is-scroll-ready');
		});
	}

	function updateEntranceAnimations() {
		var viewportHeight = window.innerHeight || document.documentElement.clientHeight;
		animationBlocks.forEach(function (block) {
			if (block.classList.contains('is-side-revealed')) {
				return;
			}
			var timing = dataNumber(block, 'data-animation-timing', 50);
			var triggerRatio = 0.9 - Math.max(0, Math.min(100, timing)) * 0.006;
			var rect = block.getBoundingClientRect();
			if (rect.top <= viewportHeight * triggerRatio) {
				block.classList.add('is-side-revealed');
			}
		});
	}

	function updatePanelParallax() {
		var viewportHeight = window.innerHeight || document.documentElement.clientHeight;
		panelParallaxBlocks.forEach(function (block) {
			var rect = block.getBoundingClientRect();
			var centerDistance = viewportHeight / 2 - (rect.top + rect.height / 2);
			var imageSpeed = dataNumber(block, 'data-image-scroll-speed', 80);
			var textSpeed = dataNumber(block, 'data-text-scroll-speed', 110);
			var configuredLimit = dataNumber(block, 'data-parallax-max-offset', 120);
			var safeLimit = Math.max(20, Math.min(configuredLimit, viewportHeight * 0.2, Math.max(rect.height * 0.3, 20)));
			var imageOffset = centerDistance * (1 - imageSpeed / 100);
			var textOffset = centerDistance * (1 - textSpeed / 100);

			imageOffset = Math.max(0 - safeLimit, Math.min(safeLimit, imageOffset));
			textOffset = Math.max(0 - safeLimit, Math.min(safeLimit, textOffset));
			block.style.setProperty('--sitb-image-parallax-y', imageOffset.toFixed(2) + 'px');
			block.style.setProperty('--sitb-text-parallax-y', textOffset.toFixed(2) + 'px');
		});
	}

	function updateDynamicEffects() {
		updateScrollEffects();
		updateEntranceAnimations();
		updatePanelParallax();
		animationFrame = null;
	}

	function requestUpdate() {
		if (animationFrame === null) {
			animationFrame = window.requestAnimationFrame(updateDynamicEffects);
		}
	}

	function refreshDynamicEffects() {
		// History restoration can preserve a pending frame without running it.
		if (animationFrame !== null) {
			window.cancelAnimationFrame(animationFrame);
		}
		updateDynamicEffects();
		// Recheck after the browser restores scroll position, which may follow pageshow.
		requestUpdate();
	}

	function recoverPage() {
		recoveryTimers.forEach(window.clearTimeout);
		recoveryTimers = [];
		observeActivation();
		refreshDynamicEffects();
		// Mobile history restoration can finish after pageshow and the first frame.
		[0, 150, 500].forEach(function (delay) {
			recoveryTimers.push(window.setTimeout(refreshDynamicEffects, delay));
		});
	}

	function observeActivation() {
		activationObservers.forEach(function (observer) {
			observer.disconnect();
		});
		activationObservers = [];
		if (!window.IntersectionObserver) {
			return;
		}
		var groups = {};
		function add(block, ratio) {
			var key = ratio.toFixed(3);
			if (!groups[key]) {
				groups[key] = [];
			}
			if (groups[key].indexOf(block) === -1) {
				groups[key].push(block);
			}
		}
		animationBlocks.forEach(function (block) {
			add(block, 0.9 - Math.max(0, Math.min(100, dataNumber(block, 'data-animation-timing', 50))) * 0.006);
		});
		scrollBlocks.forEach(function (block) {
			add(block, Math.max(0.15, Math.min(0.95, 0.65 - dataNumber(block, 'data-scroll-start', 0) / 100)));
		});
		Object.keys(groups).forEach(function (ratio) {
			var height = window.innerHeight || document.documentElement.clientHeight;
			var observer = new window.IntersectionObserver(
				function (entries) {
					if (
						entries.some(function (entry) {
							return entry.isIntersecting;
						})
					) {
						refreshDynamicEffects();
					}
				},
				{ rootMargin: '0px 0px -' + (height * (1 - Number(ratio))).toFixed(2) + 'px 0px', threshold: 0 },
			);
			groups[ratio].forEach(function (block) {
				observer.observe(block);
			});
			activationObservers.push(observer);
		});
	}

	allBlocks.forEach(enhanceShape);
	allBlocks.forEach(function (block) {
		window.SuzakuDesign.observeWidth(block);
	});
	applyManualSpacing();

	if (animationBlocks.length) {
		if (reducedMotion) {
			animationBlocks.forEach(function (block) {
				block.classList.add('is-side-revealed');
			});
		} else {
			animationBlocks.forEach(function (block) {
				block.classList.add('is-animation-ready');
			});
		}
	}

	if (reducedMotion) {
		scrollBlocks.forEach(function (block) {
			block.style.setProperty('--sbx-progress', '1');
			block.style.setProperty('--sbx-dynamic-blur', '0px');
			block.style.setProperty('--sbx-bg-scale', '1.02');
			block.style.setProperty('--sbx-copy-opacity', '1');
			block.style.setProperty('--sbx-copy-offset', '0px');
		});
		panelParallaxBlocks.forEach(function (block) {
			block.style.setProperty('--sitb-image-parallax-y', '0px');
			block.style.setProperty('--sitb-text-parallax-y', '0px');
		});
	} else if (scrollBlocks.length || animationBlocks.length || panelParallaxBlocks.length) {
		window.addEventListener('scroll', requestUpdate, { passive: true });
		window.addEventListener('pageshow', recoverPage);
		window.addEventListener('load', recoverPage);
		document.addEventListener('resume', recoverPage);
		document.addEventListener('visibilitychange', function () {
			if (document.visibilityState === 'visible') {
				recoverPage();
			}
		});
		if (window.visualViewport) {
			window.visualViewport.addEventListener('resize', recoverPage);
			window.visualViewport.addEventListener('scroll', requestUpdate, { passive: true });
		}
		document.addEventListener(
			'load',
			function (event) {
				if (event.target.tagName === 'IMG' || event.target.tagName === 'VIDEO') {
					refreshDynamicEffects();
				}
			},
			true,
		);
		if (document.fonts && document.fonts.ready) {
			document.fonts.ready.then(refreshDynamicEffects);
		}
		if (window.ResizeObserver) {
			layoutObserver = new window.ResizeObserver(requestUpdate);
			layoutObserver.observe(document.documentElement);
			animationBlocks.concat(scrollBlocks).forEach(function (block) {
				layoutObserver.observe(block);
			});
		}
		observeActivation();
		window.addEventListener('pagehide', function () {
			if (animationFrame !== null) {
				window.cancelAnimationFrame(animationFrame);
				animationFrame = null;
			}
			recoveryTimers.forEach(window.clearTimeout);
			recoveryTimers = [];
		});
		requestUpdate();
	}

	window.addEventListener('resize', function () {
		allBlocks.forEach(enhanceShape);
		applyManualSpacing();
		if (!reducedMotion && (scrollBlocks.length || animationBlocks.length || panelParallaxBlocks.length)) {
			observeActivation();
			requestUpdate();
		}
	});
})();
