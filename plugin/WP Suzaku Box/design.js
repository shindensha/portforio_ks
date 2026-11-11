(function () {
	'use strict';

	// Shared by saved markup, the editor and the front end. No external service required.
	var shapes = [
		['none', '四角'],
		['wave', '波型'],
		['waves', '連続波'],
		['mountain', '山型・三角'],
		['diagonal', '斜め直線'],
		['curve', '曲線'],
		['curve-asymmetric', '非対称の曲線'],
		['triangle-asymmetric', '非対称の三角'],
		['arrow', '矢印'],
		['split', 'スプリット'],
		['book', 'ブック'],
	];

	function number(value, fallback, min, max) {
		var parsed = typeof value === 'number' && isFinite(value) ? value : fallback;
		return Math.max(min, Math.min(max, parsed));
	}

	function color(value, fallback) {
		// ColorPalette emits hex, rgb(a) or hsl(a). Do not allow URLs or CSS declarations.
		return typeof value === 'string' && /^(#[\da-f]{3,8}|(?:rgb|hsl)a?\([\d\s.,%+\/-]+\)|[a-z]+)$/i.test(value)
			? value
			: fallback;
	}

	function background(a, primary) {
		var first = color(primary, '#101820');
		var second = color(a.backgroundColor2, '#c84332');
		var angle = number(a.backgroundAngle, 135, 0, 360);
		var stop = number(a.backgroundSplit, 50, 0, 100);
		if (a.backgroundMode === 'gradient') {
			return a.backgroundGradientType === 'radial'
				? 'radial-gradient(ellipse at center, ' + first + ', ' + second + ')'
				: 'linear-gradient(' + angle + 'deg, ' + first + ', ' + second + ')';
		}
		if (a.backgroundMode === 'two-tone') {
			var size = number(a.backgroundPatternSize, 32, 8, 200);
			if (a.backgroundPattern === 'stripes') {
				return (
					'repeating-linear-gradient(' +
					angle +
					'deg, ' +
					first +
					' 0 ' +
					size +
					'px, ' +
					second +
					' ' +
					size +
					'px ' +
					size * 2 +
					'px)'
				);
			}
			if (a.backgroundPattern === 'checkerboard') {
				return (
					'conic-gradient(from 90deg, ' +
					first +
					' 25%, ' +
					second +
					' 0 50%, ' +
					first +
					' 0 75%, ' +
					second +
					' 0) 0 0 / ' +
					size +
					'px ' +
					size +
					'px'
				);
			}
			return 'linear-gradient(' + angle + 'deg, ' + first + ' ' + stop + '%, ' + second + ' ' + stop + '%)';
		}
		return first;
	}

	function boundary(shape, t) {
		switch (shape) {
			case 'wave':
				return 0.5 + 0.46 * Math.sin(2 * Math.PI * t);
			case 'waves':
				return 0.5 + 0.46 * Math.sin(6 * Math.PI * t);
			case 'mountain':
				return 0.08 + 0.84 * Math.abs(2 * t - 1);
			case 'diagonal':
				return 0.08 + 0.84 * t;
			case 'curve':
				return 0.08 + 0.84 * Math.pow(2 * t - 1, 2);
			case 'curve-asymmetric':
				return 0.08 + 0.84 * t * t;
			case 'triangle-asymmetric':
				return 0.08 + 0.84 * (t < 0.3 ? 1 - t / 0.3 : (t - 0.3) / 0.7);
			case 'arrow':
				return 0.08 + 0.84 * (t < 0.5 ? t * 2 : (1 - t) * 2);
			case 'split':
				return t < 0.5 ? 0.15 + 1.4 * t : 0.15 + 1.4 * (t - 0.5);
			case 'book':
				return 0.12 + 0.8 * Math.sqrt(Math.abs(2 * t - 1));
			default:
				return 0;
		}
	}

	function mask(shape, position, direction, width, flip, invert) {
		if (shape === 'none') {
			return 'linear-gradient(#000, #000)';
		}
		var scale = number(width, 100, 100, 300) / 100;
		var points = [];
		for (var i = 0; i <= 160; i++) {
			var t = (i / 160 - 0.5) / scale + 0.5;
			if ((direction === 'inverse') !== Boolean(flip)) {
				t = 1 - t;
			}
			var y = boundary(shape, t);
			if (invert) {
				y = 1 - y;
			}
			points.push((i === 0 ? 'M' : 'L') + (i * 6.25).toFixed(2) + ',' + (y * 100).toFixed(3));
		}
		var path = points.join(' ') + (position === 'top' ? ' L1000,100 L0,100 Z' : ' L1000,0 L0,0 Z');
		var svg =
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 100" preserveAspectRatio="none"><path fill="white" d="' +
			path +
			'"/></svg>';
		return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
	}

	function shapeVariables(a, prefix) {
		var result = {};
		['top', 'bottom'].forEach(function (position) {
			var key = position === 'top' ? 'topShape' : 'shape';
			var shape = a[key] || 'none';
			var height = shape === 'none' ? 0 : number(a[key + 'Height'], 72, 0, 500);
			var mobile = number(a[key + 'MobileHeight'], 0, 0, 500);
			var maxHeight = Math.max(height, Math.min(height * 2.5, 500));
			var size =
				a.shapeResponsive === false
					? height + 'px'
					: 'clamp(' +
						(height * 0.7).toFixed(2) +
						'px, calc(var(--suzaku-block-width, 100vw) * ' +
						(height / 1440).toFixed(6) +
						'), ' +
						maxHeight +
						'px)';
			result['--suzaku-' + position + '-height-desktop'] = size;
			result['--suzaku-' + position + '-height-mobile'] =
				(shape === 'none' ? 0 : mobile || (a.shapeResponsive === false ? height : height * 0.7)) + 'px';
			result['--suzaku-' + position + '-mask'] = mask(
				shape,
				position,
				a[key + 'Direction'],
				a[key + 'Width'],
				a[key + 'Flip'],
				a[key + 'Invert'],
			);
			// Keep the existing adjacency and manual spacing rules working.
			result['--' + prefix + '-' + position + '-shape-height'] = 'var(--suzaku-' + position + '-height)';
		});
		return result;
	}

	var profileCache = Object.create(null);
	var blockSelector = '.wp-block-suzaku-shaped-cover, .wp-block-suzaku-split-cover';

	function edgeProfile(value) {
		if (!value || value.indexOf('data:image/svg+xml,') === -1) {
			return null;
		}
		if (profileCache[value]) {
			return profileCache[value];
		}
		var encoded = value.match(/data:image\/svg\+xml,([^"')]+)/);
		if (!encoded) {
			return null;
		}
		try {
			var path = decodeURIComponent(encoded[1]).match(/\bd="([^"]+)"/);
			var points = [];
			var pattern = /[ML]\s*([\d.]+),([\d.]+)/g;
			var point;
			while (path && (point = pattern.exec(path[1]))) {
				points.push(Number(point[2]) / 100);
				if (Number(point[1]) === 1000) {
					break;
				}
			}
			if (points.length !== 161) {
				return null;
			}
			profileCache[value] = points;
			return points;
		} catch (error) {
			return null;
		}
	}

	function joinExtent(previousHeight, previousProfile, nextHeight, nextProfile) {
		var extent = 0;
		for (var i = 0; i <= 160; i++) {
			var previousCut = previousProfile ? 1 - previousProfile[i] : 0;
			var nextCut = nextProfile ? nextProfile[i] : 0;
			extent = Math.max(extent, previousHeight * previousCut + nextHeight * nextCut);
		}
		return extent;
	}

	function edgeMetrics(node, position) {
		var empty = { height: 0, reference: 0, profile: null, shape: 'none' };
		if (!node || !node.matches(blockSelector)) {
			return empty;
		}
		var win = node.ownerDocument.defaultView;
		var css = win.getComputedStyle(node);
		var profile = edgeProfile(css.getPropertyValue('--suzaku-' + position + '-mask'));
		if (!profile) {
			return empty;
		}
		var prefix = node.classList.contains('wp-block-suzaku-split-cover') ? 'ssc' : 'sbx';
		var divider = node.querySelector('.' + prefix + '-shape--' + position);
		var reference = position === 'top' ? parseFloat(node.getAttribute('data-top-shape-height')) : NaN;
		if (!isFinite(reference)) {
			reference = divider ? parseFloat(divider.style.height) : 0;
		}
		if (!isFinite(reference) || reference <= 0) {
			return empty;
		}
		if (win.innerWidth <= 781) {
			var mobile = parseFloat(css.getPropertyValue('--suzaku-' + position + '-height-mobile'));
			if (isFinite(mobile)) {
				reference = mobile;
			}
		}
		var layer = (css.maskSize || css.webkitMaskSize || '').split(',')[position === 'top' ? 0 : 1] || '';
		var size = layer.trim().match(/^100%\s+([\d.]+)px$/);
		var height = size ? Number(size[1]) : NaN;
		if (!isFinite(height)) {
			// Resolve CSS lengths rather than duplicating clamp/media-query calculations.
			var probe = node.ownerDocument.createElement('span');
			probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;width:0;padding:0;border:0;';
			probe.style.height = 'var(--suzaku-' + position + '-height)';
			node.appendChild(probe);
			height = parseFloat(win.getComputedStyle(probe).height);
			node.removeChild(probe);
		}
		var shapeClass = Array.prototype.find.call(node.classList, function (name) {
			return name.indexOf(prefix + '-' + position + '-') === 0;
		});
		return {
			height: isFinite(height) ? height : reference,
			reference: reference,
			profile: profile,
			shape: shapeClass ? shapeClass.slice((prefix + '-' + position + '-').length) : 'none',
		};
	}

	function updateSpacing(node) {
		if (!node || !node.matches(blockSelector)) {
			return;
		}
		var previous = edgeMetrics(node.previousElementSibling, 'bottom');
		var next = edgeMetrics(node, 'top');
		var current = joinExtent(previous.height, previous.profile, next.height, next.profile);
		var reference = joinExtent(previous.reference, previous.profile, next.reference, next.profile);
		var adjustment = (reference - current).toFixed(3) + 'px';
		if (node.style.getPropertyValue('--suzaku-spacing-adjustment') !== adjustment) {
			node.style.setProperty('--suzaku-spacing-adjustment', adjustment);
		}
		if (previous.shape !== 'none' && previous.shape === next.shape) {
			node.style.setProperty('--suzaku-auto-spacing', (0 - current).toFixed(3) + 'px');
		} else {
			node.style.removeProperty('--suzaku-auto-spacing');
		}
	}

	function updateNeighborSpacing(node) {
		updateSpacing(node);
		updateSpacing(node.nextElementSibling);
	}

	function observeWidth(node) {
		var win = node.ownerDocument.defaultView;
		function update() {
			// Layout width remains stable while the content animates or the theme transforms it.
			var width = node.clientWidth;
			if (width > 0) {
				node.style.setProperty('--suzaku-block-width', width + 'px');
			}
			updateNeighborSpacing(node);
		}
		update();
		if (win.ResizeObserver) {
			var observer = new win.ResizeObserver(update);
			observer.observe(node);
			return function () {
				observer.disconnect();
			};
		}
		win.addEventListener('resize', update);
		return function () {
			win.removeEventListener('resize', update);
		};
	}

	var pinAnimations = {
		entrance: [
			['none', 'なし'],
			['fade', 'フェード'],
			['up', '下から登場'],
			['down', '上から登場'],
			['left', '右から登場'],
			['right', '左から登場'],
			['zoom-in', 'ズームイン'],
			['zoom-out', 'ズームアウト'],
			['rotate', '回転'],
			['blur', 'ぼかしから表示'],
		],
		middle: [
			['none', 'そのまま留まる'],
			['zoom-in', 'ゆっくり拡大'],
			['zoom-out', 'ゆっくり縮小'],
			['left', '左へ移動'],
			['right', '右へ移動'],
			['up', '上へ移動'],
			['down', '下へ移動'],
			['rotate', 'ゆっくり回転'],
			['blur', '徐々にぼかす'],
		],
		exit: [
			['none', 'なし'],
			['fade', 'フェード'],
			['up', '上へ退出'],
			['down', '下へ退出'],
			['left', '左へ退出'],
			['right', '右へ退出'],
			['zoom-in', '拡大して退出'],
			['zoom-out', '縮小して退出'],
			['rotate', '回転して退出'],
			['blur', 'ぼかして退出'],
		],
	};

	function pinFrame(a, progress) {
		var p = number(progress, 0.5, 0, 1);
		var enter = number(a.entranceShare, 20, 5, 40) / 100;
		var exit = number(a.exitShare, 20, 5, 40) / 100;
		var strength = number(a.animationStrength, 100, 0, 100) / 100;
		function smooth(value) {
			var t = Math.max(0, Math.min(1, value));
			return t * t * (3 - 2 * t);
		}
		var entering = 1 - smooth(p / enter);
		var middle = smooth((p - enter) / (1 - enter - exit));
		var leaving = smooth((p - (1 - exit)) / exit);
		var pose = { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0, blur: 0 };
		function edge(type, amount, intro) {
			if (
				!pinAnimations[intro ? 'entrance' : 'exit'].some(function (option) {
					return option[0] === type;
				}) ||
				type === 'none'
			) {
				return;
			}
			pose.opacity *= 1 - amount;
			var move = amount * strength;
			if (type === 'up') {
				pose.y += (intro ? 30 : -30) * move;
			}
			if (type === 'down') {
				pose.y += (intro ? -30 : 30) * move;
			}
			if (type === 'left') {
				pose.x += (intro ? 30 : -30) * move;
			}
			if (type === 'right') {
				pose.x += (intro ? -30 : 30) * move;
			}
			if (type === 'zoom-in') {
				pose.scale *= 1 + (intro ? -0.25 : 0.25) * move;
			}
			if (type === 'zoom-out') {
				pose.scale *= 1 + (intro ? 0.25 : -0.25) * move;
			}
			if (type === 'rotate') {
				pose.rotate += (intro ? -10 : 10) * move;
				pose.scale *= 1 - 0.1 * move;
			}
			if (type === 'blur') {
				pose.blur += 18 * move;
			}
		}
		edge(a.entranceAnimation || 'fade', entering, true);
		var middleType = a.middleAnimation;
		var movement = middle * strength;
		var middlePose = { x: 0, y: 0, scale: 1, rotate: 0, blur: 0 };
		if (middleType === 'zoom-in') {
			middlePose.scale = 1 + 0.12 * movement;
		}
		if (middleType === 'zoom-out') {
			middlePose.scale = 1 - 0.12 * movement;
		}
		if (middleType === 'rotate') {
			middlePose.rotate = 5 * movement;
			middlePose.scale = 1 + 0.08 * movement;
		}
		if (middleType === 'blur') {
			middlePose.blur = 6 * movement;
		}
		if (middleType === 'left' || middleType === 'right') {
			middlePose.x = (middleType === 'left' ? -5 : 5) * movement;
			middlePose.scale = 1 + 0.12 * strength;
		}
		if (middleType === 'up' || middleType === 'down') {
			middlePose.y = (middleType === 'up' ? -5 : 5) * movement;
			middlePose.scale = 1 + 0.12 * strength;
		}
		// Pan starts enlarged and keeps that scale across all phases. Applying the
		// middle pose to the image separately lets copy retain its normal geometry.
		if (!a.middleImageOnly) {
			pose.x += middlePose.x;
			pose.y += middlePose.y;
			pose.scale *= middlePose.scale;
			pose.rotate += middlePose.rotate;
			pose.blur += middlePose.blur;
		}
		edge(a.exitAnimation || 'fade', leaving, false);
		return {
			'--spn-progress': p.toFixed(4),
			'--spn-scene-opacity': pose.opacity.toFixed(4),
			'--spn-scene-x': pose.x.toFixed(3) + '%',
			'--spn-scene-y': pose.y.toFixed(3) + '%',
			'--spn-scene-scale': pose.scale.toFixed(4),
			'--spn-scene-rotate': pose.rotate.toFixed(3) + 'deg',
			'--spn-scene-blur': pose.blur.toFixed(3) + 'px',
			'--spn-image-x': (a.middleImageOnly ? middlePose.x : 0).toFixed(3) + '%',
			'--spn-image-y': (a.middleImageOnly ? middlePose.y : 0).toFixed(3) + '%',
			'--spn-image-scale': (a.middleImageOnly ? middlePose.scale : 1).toFixed(4),
			'--spn-image-rotate': (a.middleImageOnly ? middlePose.rotate : 0).toFixed(3) + 'deg',
			'--spn-image-blur': (a.middleImageOnly ? middlePose.blur : 0).toFixed(3) + 'px',
		};
	}

	function backgroundParallaxFrame(top, height, viewportHeight, strength) {
		var travel = Math.min(180, Math.max(40, viewportHeight * 0.2));
		// Keep an extra 80px beyond the movement range for blurred image edges.
		var overscan = travel + 80;
		var distance = ((viewportHeight / 2 - (top + height / 2)) * number(strength, 25, 0, 60)) / 100;
		return {
			'--sbx-parallax-overscan': overscan.toFixed(2) + 'px',
			'--sbx-parallax-y': Math.max(-travel, Math.min(travel, distance)).toFixed(2) + 'px',
		};
	}

	window.SuzakuDesign = {
		pinAnimations: pinAnimations,
		pinFrame: pinFrame,
		backgroundParallaxFrame: backgroundParallaxFrame,
		shapes: shapes,
		background: background,
		mask: mask,
		shapeVariables: shapeVariables,
		observeWidth: observeWidth,
		updateSpacing: updateNeighborSpacing,
		edgeProfile: edgeProfile,
		joinExtent: joinExtent,
	};
})();
