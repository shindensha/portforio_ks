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
	var mobileHoverBlocks = Array.prototype.slice.call(
		document.querySelectorAll('.has-hover-mobile-scroll:not(.is-editor-preview)'),
	);
	var pinnedBlocks = Array.prototype.slice.call(
		document.querySelectorAll('.wp-block-suzaku-pinned-box:not(.is-editor-preview)'),
	);
	var backgroundParallaxBlocks = Array.prototype.slice.call(
		document.querySelectorAll('.sbx-cover.has-background-parallax:not(.is-editor-preview)'),
	);
	var pinOverflowCache = new WeakMap();
	var motionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
	var reducedMotion = motionMedia.matches;
	var animationFrame = null;
	var recoveryTimers = [];
	var activationObservers = [];
	var layoutObserver = null;
	var historyRestored = false;
	var pageWasHidden = false;
	var typingStates = [];
	var hoverMedia = window.matchMedia('(hover: hover) and (pointer: fine)');

	function isHistoryNavigation() {
		try {
			var performance = window.performance;
			var entries = performance && performance.getEntriesByType ? performance.getEntriesByType('navigation') : [];
			if (entries.length && entries[0].type === 'back_forward') {
				return true;
			}
		} catch (error) {
			/* Fall back to legacy navigation timing below. */
		}
		try {
			return Boolean(performance && performance.navigation && performance.navigation.type === 2);
		} catch (error) {
			return false;
		}
	}

	function restoreContentVisibility() {
		var firstRestore = !historyRestored;
		historyRestored = true;
		typingStates.forEach(finishTyping);
		mobileHoverBlocks.forEach(function (block) {
			block.classList.add('is-hover-mobile-revealed');
		});
		// Make the cached snapshot readable even before any restored animation frame runs.
		// A document-level CSS guard also covers content replaced by navigation plugins.
		document.documentElement.classList.add('suzaku-history-restored');
		updatePinnedEffects();
		updateBackgroundParallax();
		animationBlocks.forEach(function (block) {
			block.classList.add('is-side-revealed');
		});
		scrollBlocks.forEach(function (block) {
			block.style.setProperty('--sbx-copy-opacity', '1');
			block.style.setProperty('--sbx-copy-offset', '0px');
		});
		if (firstRestore) {
			// Resolve the visible styles now, rather than caching a paused opacity transition.
			document
				.querySelectorAll(
					'.sbx-cover .sbx-text-column, .sbx-cover .sbx-copy, .suzaku-split-cover .ssc-text-panel, .suzaku-image-text-box .sitb-text-panel, .spn-track .spn-scene',
				)
				.forEach(function (node) {
					window.getComputedStyle(node).getPropertyValue('opacity');
				});
		}
	}

	// History traversal may reload the document instead of restoring bfcache.
	if (isHistoryNavigation()) {
		restoreContentVisibility();
	}
	window.addEventListener(
		'pageshow',
		function (event) {
			if (event.persisted || pageWasHidden || isHistoryNavigation()) {
				restoreContentVisibility();
			}
			if (!reducedMotion) {
				recoverPage();
			}
		},
		true,
	);
	window.addEventListener(
		'popstate',
		function () {
			restoreContentVisibility();
			if (!reducedMotion) {
				recoverPage();
			}
		},
		true,
	);
	window.addEventListener(
		'pagehide',
		function () {
			pageWasHidden = true;
			restoreContentVisibility();
			if (animationFrame !== null) {
				window.cancelAnimationFrame(animationFrame);
				animationFrame = null;
			}
			recoveryTimers.forEach(window.clearTimeout);
			recoveryTimers = [];
		},
		true,
	);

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

	function characters(text) {
		if (window.Intl && window.Intl.Segmenter) {
			return Array.from(new window.Intl.Segmenter('ja', { granularity: 'grapheme' }).segment(text), function (part) {
				return part.segment;
			});
		}
		// Keep combining marks, variation selectors, emoji modifiers and ZWJ emoji together.
		var result = [];
		var marks;
		try {
			marks = new RegExp('\\p{Mark}', 'u');
		} catch (error) {
			marks = /[\u0300-\u036f\u3099\u309a]/;
		}
		Array.from(text).forEach(function (part) {
			var last = result[result.length - 1];
			var code = part.codePointAt(0);
			var flag = code >= 0x1f1e6 && code <= 0x1f1ff;
			var previousFlag =
				last && Array.from(last).length === 1 && last.codePointAt(0) >= 0x1f1e6 && last.codePointAt(0) <= 0x1f1ff;
			if (
				last &&
				(marks.test(part) ||
					/[\ufe00-\ufe0f\u200d]/.test(part) ||
					(code >= 0x1f3fb && code <= 0x1f3ff) ||
					last.slice(-1) === '\u200d' ||
					(flag && previousFlag))
			) {
				result[result.length - 1] += part;
			} else {
				result.push(part);
			}
		});
		return result;
	}

	function finishTyping(state) {
		window.clearTimeout(state.timer);
		window.clearTimeout(state.watchdog);
		state.done = true;
		state.block.classList.remove('is-typing-ready');
		state.chars.forEach(function (span) {
			if (span.parentNode) {
				span.parentNode.replaceChild(document.createTextNode(span.textContent), span);
			}
		});
		state.roots.forEach(function (root) {
			root.normalize();
		});
		state.chars = [];
	}

	function startTyping(state) {
		if (state.started || state.done) {
			return;
		}
		state.started = true;
		var duration = Math.min(12000, state.chars.length * state.speed);
		var start = Date.now();
		var shown = 0;
		function tick() {
			if (state.done) {
				return;
			}
			var count = Math.min(
				state.chars.length,
				Math.floor(((Date.now() - start) / Math.max(1, duration)) * state.chars.length) + 1,
			);
			while (shown < count) {
				state.chars[shown++].classList.add('is-typed');
			}
			if (shown >= state.chars.length) {
				finishTyping(state);
			} else {
				state.timer = window.setTimeout(tick, Math.min(state.speed, 40));
			}
		}
		// A bounded fallback prevents a suspended or interrupted animation leaving text hidden.
		state.watchdog = window.setTimeout(function () {
			finishTyping(state);
		}, duration + 1000);
		tick();
	}

	function prepareTyping(block) {
		if (reducedMotion || historyRestored) {
			return;
		}
		var target = block.getAttribute('data-typing-target');
		var selector =
			target === 'heading'
				? '.sbx-heading, .ssc-heading, .sitb-heading, .spn-heading'
				: target === 'body'
					? '.sbx-body, .ssc-body, .sitb-body, .spn-body'
					: '.sbx-heading, .sbx-body, .ssc-heading, .ssc-body, .sitb-heading, .sitb-body, .spn-heading, .spn-body';
		var state = {
			block: block,
			roots: Array.prototype.slice.call(block.querySelectorAll(selector)),
			chars: [],
			speed: Math.max(10, Math.min(150, dataNumber(block, 'data-typing-speed', 40))),
			timing: Math.max(0, Math.min(100, dataNumber(block, 'data-typing-timing', 50))),
			started: false,
			done: false,
			timer: null,
			watchdog: null,
		};
		try {
			state.roots.forEach(function (root) {
				var walker = document.createTreeWalker(root, 4);
				var nodes = [];
				while (walker.nextNode()) {
					if (!walker.currentNode.parentElement.closest('script, style, [aria-hidden="true"]')) {
						nodes.push(walker.currentNode);
					}
				}
				nodes.forEach(function (node) {
					var fragment = document.createDocumentFragment();
					characters(node.nodeValue).forEach(function (character) {
						var span = document.createElement('span');
						span.className = 'suzaku-typing-char';
						span.textContent = character;
						fragment.appendChild(span);
						state.chars.push(span);
					});
					node.parentNode.replaceChild(fragment, node);
				});
			});
			if (!state.chars.length) {
				return;
			}
			typingStates.push(state);
			block.classList.add('is-typing-ready');
			block.addEventListener('mouseenter', refreshDynamicEffects);
			block.addEventListener('mouseleave', function () {
				if (block.classList.contains('has-hover-reveal') && state.started) {
					finishTyping(state);
				}
			});
			block.addEventListener('focusin', function () {
				block.classList.add('is-side-revealed');
				finishTyping(state);
			});
		} catch (error) {
			finishTyping(state);
		}
	}

	function updateTyping() {
		var height = window.innerHeight || document.documentElement.clientHeight;
		typingStates.forEach(function (state) {
			if (state.done || state.started) {
				return;
			}
			var block = state.block;
			if (
				block.classList.contains('is-pin-ready') &&
				(dataNumber(block, 'data-pin-progress', 0) < 0.04 ||
					parseFloat(block.style.getPropertyValue('--spn-scene-opacity')) < 0.3)
			) {
				return;
			}
			if (historyRestored || reducedMotion) {
				finishTyping(state);
				return;
			}
			var pointerReveal = block.classList.contains('has-hover-reveal') && window.innerWidth > 781 && hoverMedia.matches;
			if (pointerReveal && !block.matches(':hover') && !block.contains(document.activeElement)) {
				return;
			}
			if (block.classList.contains('is-hover-mobile-ready') && !block.classList.contains('is-hover-mobile-revealed')) {
				return;
			}
			if (block.classList.contains('has-side-reveal') && !block.classList.contains('is-side-revealed')) {
				return;
			}
			if (
				block.getAttribute('data-scroll-effect') === 'true' &&
				!block.classList.contains('has-hover-reveal') &&
				parseFloat(block.style.getPropertyValue('--sbx-progress')) < 0.5
			) {
				return;
			}
			var rect = block.getBoundingClientRect();
			if (
				rect.bottom > 0 &&
				(pointerReveal ||
					block.classList.contains('is-hover-mobile-revealed') ||
					rect.top <= height * (0.9 - state.timing * 0.006))
			) {
				startTyping(state);
			}
		});
	}

	function updateMobileHover() {
		var mobile = window.innerWidth <= 781 || !hoverMedia.matches;
		var height = window.innerHeight || document.documentElement.clientHeight;
		mobileHoverBlocks.forEach(function (block) {
			if (!mobile || reducedMotion || motionMedia.matches || historyRestored) {
				block.classList.remove('is-hover-mobile-ready');
				return;
			}
			block.classList.add('is-hover-mobile-ready');
			var rect = block.getBoundingClientRect();
			if ((rect.bottom > 0 && rect.top <= height * 0.8) || block.contains(document.activeElement)) {
				block.classList.add('is-hover-mobile-revealed');
			}
		});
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

			progress = historyRestored ? 1 : Math.max(0, Math.min(1, progress));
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
			if (historyRestored || rect.top <= viewportHeight * triggerRatio) {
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

	function updatePinnedEffects() {
		var viewport = window.innerHeight || document.documentElement.clientHeight;
		var mobile = window.innerWidth <= 781;
		var admin = document.getElementById('wpadminbar');
		var adminHeight =
			admin && window.getComputedStyle(admin).position === 'fixed' ? admin.getBoundingClientRect().height : 0;
		pinnedBlocks.forEach(function (block) {
			var stage = block.querySelector('.spn-stage');
			if (!stage) {
				return;
			}
			block.style.setProperty('--spn-screen-width', (document.documentElement.clientWidth || window.innerWidth) + 'px');
			if (
				reducedMotion ||
				motionMedia.matches ||
				(mobile && block.getAttribute('data-pin-mobile') === 'false') ||
				(window.CSS && window.CSS.supports && !window.CSS.supports('position', 'sticky'))
			) {
				block.classList.remove('is-pin-ready');
				return;
			}
			var top = Math.min(Math.max(0, dataNumber(block, 'data-pin-top', 0)) + adminHeight, viewport * 0.4);
			block.style.setProperty('--spn-top', top.toFixed(2) + 'px');
			block.classList.add('is-pin-ready');
			if (!pinOverflowCache.has(block)) {
				var ancestor = block.parentElement;
				var clipped = false;
				while (ancestor && ancestor !== document.documentElement) {
					var css = window.getComputedStyle(ancestor);
					if (/(auto|scroll|hidden|overlay)/.test(css.overflow + ' ' + css.overflowX + ' ' + css.overflowY)) {
						clipped = true;
						break;
					}
					ancestor = ancestor.parentElement;
				}
				pinOverflowCache.set(block, clipped);
			}
			// Theme wrappers can create a non-scrolling sticky container. Translate
			// the stage within its track in that case, without changing theme styles.
			block.classList.toggle('has-pin-scroll-fallback', pinOverflowCache.get(block));
			var rect = block.getBoundingClientRect();
			var stageHeight = stage.getBoundingClientRect().height || viewport - top;
			var range = Math.max(1, rect.height - stageHeight);
			var progress = Math.max(0, Math.min(1, (top - rect.top) / range));
			block.style.setProperty('--spn-stage-offset', Math.max(0, Math.min(range, top - rect.top)).toFixed(2) + 'px');
			var settings = historyRestored
				? { entranceAnimation: 'none', middleAnimation: 'none', exitAnimation: 'none' }
				: {
						entranceAnimation: block.getAttribute('data-pin-entrance') || 'zoom-in',
						middleAnimation: block.getAttribute('data-pin-middle') || 'none',
						middleImageOnly: block.getAttribute('data-pin-middle-image-only') === 'true',
						exitAnimation: block.getAttribute('data-pin-exit') || 'fade',
						entranceShare: dataNumber(block, 'data-pin-entrance-share', 20),
						exitShare: dataNumber(block, 'data-pin-exit-share', 20),
						animationStrength: dataNumber(block, 'data-pin-strength', 100),
					};
			var frame = window.SuzakuDesign.pinFrame(settings, progress);
			Object.keys(frame).forEach(function (name) {
				block.style.setProperty(name, frame[name]);
			});
			block.setAttribute('data-pin-progress', progress.toFixed(4));
		});
	}

	function updateBackgroundParallax() {
		var viewport = window.innerHeight || document.documentElement.clientHeight;
		backgroundParallaxBlocks.forEach(function (block) {
			if (reducedMotion || motionMedia.matches) {
				block.style.setProperty('--sbx-parallax-y', '0px');
				return;
			}
			var rect = block.getBoundingClientRect();
			var frame = window.SuzakuDesign.backgroundParallaxFrame(
				rect.top,
				rect.height,
				viewport,
				dataNumber(block, 'data-background-parallax-strength', 25),
			);
			Object.keys(frame).forEach(function (name) {
				block.style.setProperty(name, frame[name]);
			});
		});
	}

	function updateDynamicEffects() {
		updatePinnedEffects();
		updateBackgroundParallax();
		updateScrollEffects();
		updateEntranceAnimations();
		updatePanelParallax();
		updateMobileHover();
		updateTyping();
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
		typingStates.forEach(function (state) {
			if (!state.done) {
				add(state.block, 0.9 - state.timing * 0.006);
			}
		});
		mobileHoverBlocks.forEach(function (block) {
			add(block, 0.8);
		});
		pinnedBlocks.concat(backgroundParallaxBlocks).forEach(function (block) {
			add(block, 0.95);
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
	updatePinnedEffects();
	updateBackgroundParallax();
	mobileHoverBlocks.forEach(function (block) {
		if (!reducedMotion && !historyRestored && (window.innerWidth <= 781 || !hoverMedia.matches)) {
			block.classList.add('is-hover-mobile-ready');
			var copy = block.querySelector('.sbx-copy');
			if (copy) {
				window.getComputedStyle(copy).getPropertyValue('opacity');
			}
		}
		block.addEventListener('focusin', function () {
			block.classList.add('is-hover-mobile-revealed');
			block.classList.add('is-side-revealed');
		});
	});
	document.querySelectorAll('.has-suzaku-typing:not(.is-editor-preview)').forEach(prepareTyping);
	if (motionMedia.addEventListener) {
		motionMedia.addEventListener('change', function (event) {
			if (event.matches) {
				typingStates.forEach(finishTyping);
				mobileHoverBlocks.forEach(function (block) {
					block.classList.add('is-hover-mobile-revealed');
				});
				updatePinnedEffects();
				updateBackgroundParallax();
			}
		});
	}
	var hasDynamicEffects =
		scrollBlocks.length ||
		animationBlocks.length ||
		panelParallaxBlocks.length ||
		typingStates.length ||
		mobileHoverBlocks.length ||
		pinnedBlocks.length ||
		backgroundParallaxBlocks.length;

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
	} else if (hasDynamicEffects) {
		window.addEventListener('scroll', requestUpdate, { passive: true });
		window.addEventListener('load', recoverPage);
		document.addEventListener('resume', recoverPage);
		document.addEventListener('visibilitychange', function () {
			if (document.visibilityState === 'visible') {
				recoverPage();
			} else {
				typingStates.forEach(finishTyping);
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
			animationBlocks
				.concat(
					scrollBlocks,
					mobileHoverBlocks,
					pinnedBlocks,
					backgroundParallaxBlocks,
					typingStates.map(function (state) {
						return state.block;
					}),
				)
				.forEach(function (block) {
					layoutObserver.observe(block);
				});
		}
		observeActivation();
		requestUpdate();
	}

	window.addEventListener('resize', function () {
		pinOverflowCache = new WeakMap();
		allBlocks.forEach(enhanceShape);
		applyManualSpacing();
		if (!reducedMotion && hasDynamicEffects) {
			observeActivation();
			requestUpdate();
		}
	});
})();
