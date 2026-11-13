/**
 * WP-NECO テーブル — spreadsheet-style editor.
 *
 * One hidden textarea stays mounted over the active cell, so typing starts editing at once
 * and Japanese IME composition is never interrupted (its value and caret are not rewritten
 * while composing).
 */
import { __ } from '@wordpress/i18n';
import {
	InspectorControls,
	useBlockProps,
	useSettings,
} from '@wordpress/block-editor';
import {
	Button,
	ColorPalette,
	Dropdown,
	PanelBody,
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import {
	createPortal,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import * as M from './model';
import { csvRows, toCSV } from './csv';
import { cellStyle } from './save';

type Palette = Array< { name: string; slug: string; color: string } >;
type Selection = { a: M.Point; b: M.Point };

const address = ( p: M.Point ) => M.columnName( p.c ) + ( p.r + 1 );

function toHex( stored: string, palette: Palette ): string | undefined {
	const match = /^var:preset\|color\|(.+)$/.exec( stored || '' );
	if ( match ) {
		return palette.find( ( c ) => c.slug === match[ 1 ] )?.color;
	}
	return stored || undefined;
}

function toStored( hex: string | undefined, palette: Palette ): string {
	if ( ! hex ) {
		return '';
	}
	const match = palette.find(
		( c ) => c.color.toLowerCase() === hex.toLowerCase()
	);
	if ( match ) {
		return `var:preset|color|${ match.slug }`;
	}
	return /^#[0-9a-f]{3}$/i.test( hex )
		? '#' + hex.slice( 1 ).replace( /./g, ( ch ) => ch + ch )
		: hex.slice( 0, 7 );
}

function FontSizeControl( {
	value,
	mixed,
	selectionKey,
	onChange,
	onDone,
}: any ) {
	const [ draft, setDraft ] = useState(
		mixed || ! value ? '' : String( value )
	);
	const dirty = useRef( false );
	useEffect( () => {
		setDraft( mixed || ! value ? '' : String( value ) );
		dirty.current = false;
	}, [ value, mixed, selectionKey ] );
	const commit = () => {
		if ( ! dirty.current ) {
			return;
		}
		const size =
			draft === ''
				? 0
				: Math.min(
						M.MAX_FONT_SIZE,
						Math.max(
							M.MIN_FONT_SIZE,
							Math.round( Number( draft ) ) || M.MIN_FONT_SIZE
						)
				  );
		dirty.current = false;
		setDraft( size ? String( size ) : '' );
		onChange( size );
	};
	return (
		// eslint-disable-next-line jsx-a11y/label-has-associated-control -- the input is inside the label.
		<label className="nt-font-size">
			<span>{ __( '文字サイズ', 'wp-neco' ) }</span>
			<input
				type="number"
				min={ M.MIN_FONT_SIZE }
				max={ M.MAX_FONT_SIZE }
				step={ 1 }
				value={ draft }
				placeholder={
					mixed ? __( '混在', 'wp-neco' ) : __( '標準', 'wp-neco' )
				}
				aria-label={ __( 'フォントサイズ', 'wp-neco' ) }
				title={ __(
					'8〜96px。空欄で標準サイズに戻します。',
					'wp-neco'
				) }
				onChange={ ( e ) => {
					const raw = e.target.value;
					const size = Number( raw );
					setDraft( raw );
					dirty.current = true;
					if (
						raw === '' ||
						( Number.isInteger( size ) &&
							size >= M.MIN_FONT_SIZE &&
							size <= M.MAX_FONT_SIZE )
					) {
						onChange( raw === '' ? 0 : size );
					}
				} }
				onBlur={ commit }
				onKeyDownCapture={ ( e ) => {
					e.stopPropagation();
					if ( e.nativeEvent.isComposing || e.keyCode === 229 ) {
						return;
					}
					if ( e.key === 'Enter' ) {
						e.preventDefault();
						commit();
						onDone();
					}
				} }
			/>
			<span className="nt-font-unit">px</span>
		</label>
	);
}

export default function Edit( { attributes, setAttributes, clientId }: any ) {
	const normalized = useMemo(
		() => M.normalize( attributes.data ),
		[ attributes.data ]
	);
	const [ preview, setPreview ] = useState< M.TableData | null >( null );
	const [ csvError, setCsvError ] = useState( '' );
	const data = preview || normalized;
	const [ selection, setSelection ] = useState< Selection >( {
		a: { r: 0, c: 0 },
		b: { r: 0, c: 0 },
	} );
	const [ editing, setEditing ] = useState< M.Point | null >( null );
	const [ resizeInfo, setResizeInfo ] = useState< any >( null );
	const [ message, setMessage ] = useState( '' );

	const gridRef = useRef< HTMLDivElement >( null );
	const inputRef = useRef< HTMLTextAreaElement >( null );
	const dataRef = useRef( data );
	const selectionRef = useRef( selection );
	const dragRef = useRef< { a: M.Point } | null >( null );
	const resizeRef = useRef< any >( null );
	const frameRef = useRef< number | null >( null );
	const lastPoint = useRef< { x: number; y: number } | null >( null );
	const editInitial = useRef( '' );
	const editingRef = useRef< M.Point | null >( null );
	const composingRef = useRef( false );
	const compositionCell = useRef< M.Point | null >( null );
	const compositionEnded = useRef( 0 );
	const helpId = useRef(
		'nt-help-' + Math.random().toString( 36 ).slice( 2 )
	);
	dataRef.current = data;
	selectionRef.current = selection;

	const [ themeColors, customColors, defaultColors ] = useSettings(
		'color.palette.theme',
		'color.palette.custom',
		'color.palette.default'
	);
	const palette: Palette = [
		...( ( themeColors as Palette ) || [] ),
		...( ( customColors as Palette ) || [] ),
		...( ( defaultColors as Palette ) || [] ),
	];

	const box = M.range( data, selection.a, selection.b );
	const active = M.owner( data, selection.a.r, selection.a.c );
	const chosen = M.selected( data, box );
	const hasMerge = chosen.some(
		( { cell } ) => cell.rowspan > 1 || cell.colspan > 1
	);
	const rangeName =
		address( { r: box.r0, c: box.c0 } ) +
		( box.r0 !== box.r1 || box.c0 !== box.c1
			? ':' + address( { r: box.r1, c: box.c1 } )
			: '' );
	const width = data.widths.reduce( ( a, b ) => a + b, 0 );

	const view = () => gridRef.current?.ownerDocument.defaultView as Window;

	function apply( next: M.TableData ) {
		dataRef.current = next;
		setAttributes( { data: next } );
		setMessage( '' );
	}
	function focusGrid() {
		inputRef.current?.focus( { preventScroll: true } );
	}
	function currentBox() {
		const s = selectionRef.current;
		return M.range( dataRef.current, s.a, s.b );
	}
	function format( props: M.CellPatch ) {
		apply( M.patch( dataRef.current, currentBox(), props ) );
	}
	function writeText( point: M.Point, value: string ) {
		const d = dataRef.current;
		if ( M.owner( d, point.r, point.c ).cell.text === value ) {
			return;
		}
		apply( M.patch( d, M.range( d, point ), { text: value } ) );
	}
	function finishEditing( cancel = false ) {
		if ( ! editingRef.current ) {
			return;
		}
		writeText(
			editingRef.current,
			cancel ? editInitial.current : inputRef.current?.value ?? ''
		);
		editingRef.current = null;
		setEditing( null );
		if ( ! composingRef.current && inputRef.current ) {
			inputRef.current.value = '';
		}
	}
	function choose( a: M.Point, b: M.Point = a ) {
		finishEditing();
		const d = dataRef.current;
		const safe = ( p: M.Point ) => ( {
			r: Math.max( 0, Math.min( p.r, d.heights.length - 1 ) ),
			c: Math.max( 0, Math.min( p.c, d.widths.length - 1 ) ),
		} );
		const next = { a: safe( a ), b: safe( b ) };
		selectionRef.current = next;
		setSelection( next );
		if ( inputRef.current && ! composingRef.current ) {
			inputRef.current.value = '';
		}
	}
	function startNativeEdit() {
		if ( editingRef.current ) {
			return;
		}
		const s = selectionRef.current;
		const x = M.owner( dataRef.current, s.a.r, s.a.c );
		editInitial.current = x.cell.text;
		const point = { r: x.r, c: x.c };
		selectionRef.current = { a: point, b: point };
		setSelection( selectionRef.current );
		editingRef.current = point;
		setEditing( point );
	}
	function beginEdit( value?: string ) {
		if ( composingRef.current ) {
			return;
		}
		startNativeEdit();
		const input = inputRef.current;
		const point = editingRef.current as M.Point;
		if ( ! input ) {
			return;
		}
		input.value =
			value === undefined
				? M.owner( dataRef.current, point.r, point.c ).cell.text
				: value;
		focusGrid();
		input.setSelectionRange( input.value.length, input.value.length );
		if ( value !== undefined ) {
			writeText( point, input.value );
		}
	}

	function positionInput() {
		const grid = gridRef.current;
		const input = inputRef.current;
		if ( ! grid || ! input ) {
			return;
		}
		const point = M.owner(
			dataRef.current,
			selectionRef.current.a.r,
			selectionRef.current.a.c
		);
		const td = grid.querySelector< HTMLElement >(
			`[data-row="${ point.r }"][data-col="${ point.c }"]`
		);
		if ( ! td ) {
			return;
		}
		const rect = td.getBoundingClientRect();
		const parent = grid.getBoundingClientRect();
		input.style.left = `${
			rect.left - parent.left + grid.scrollLeft - grid.clientLeft
		}px`;
		input.style.top = `${
			rect.top - parent.top + grid.scrollTop - grid.clientTop
		}px`;
		input.style.width = `${ rect.width }px`;
		input.style.height = `${ rect.height }px`;
		const style = view().getComputedStyle( td );
		for ( const key of [
			'fontSize',
			'fontFamily',
			'fontWeight',
			'fontStyle',
			'color',
			'backgroundColor',
			'textAlign',
		] as const ) {
			( input.style as any )[ key ] = style[ key ];
		}
	}
	// eslint-disable-next-line react-hooks/exhaustive-deps
	useLayoutEffect( positionInput, [ data, selection, editing ] );
	useEffect( () => {
		const grid = gridRef.current;
		const Observer =
			grid && ( grid.ownerDocument.defaultView as any ).ResizeObserver;
		if ( ! grid || ! Observer ) {
			return undefined;
		}
		const observer = new Observer( positionInput );
		observer.observe( grid );
		observer.observe( grid.querySelector( 'table' ) );
		return () => observer.disconnect();
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	function stopFrame() {
		if ( frameRef.current !== null && gridRef.current ) {
			view().cancelAnimationFrame( frameRef.current );
		}
		frameRef.current = null;
	}
	function finishPointer( event?: PointerEvent | React.PointerEvent ) {
		if ( resizeRef.current ) {
			resizeRef.current = null;
			apply( dataRef.current );
			setPreview( null );
			setResizeInfo( null );
		}
		dragRef.current = null;
		lastPoint.current = null;
		stopFrame();
		const grid = gridRef.current;
		if ( grid && event && grid.hasPointerCapture?.( event.pointerId ) ) {
			grid.releasePointerCapture( event.pointerId );
		}
	}
	useEffect( () => {
		const grid = gridRef.current;
		if ( ! grid ) {
			return undefined;
		}
		const doc = grid.ownerDocument;
		const win = doc.defaultView as Window;
		// A drag released outside the table still ends.
		const end = ( event: PointerEvent ) => finishPointer( event );
		const blur = () => finishPointer();
		doc.addEventListener( 'pointerup', end );
		doc.addEventListener( 'pointercancel', end );
		win.addEventListener( 'blur', blur );
		return () => {
			doc.removeEventListener( 'pointerup', end );
			doc.removeEventListener( 'pointercancel', end );
			win.removeEventListener( 'blur', blur );
			stopFrame();
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	function extendAt( x: number, y: number ) {
		const grid = gridRef.current;
		if ( ! grid || ! dragRef.current ) {
			return;
		}
		const rect = grid.getBoundingClientRect();
		const node = grid.ownerDocument.elementFromPoint(
			Math.max( rect.left + 42, Math.min( rect.right - 12, x ) ),
			Math.max( rect.top + 36, Math.min( rect.bottom - 12, y ) )
		);
		const td = node?.closest< HTMLElement >( '[data-nt-cell]' );
		if ( td && grid.contains( td ) ) {
			choose( dragRef.current.a, {
				r: Number( td.dataset.row ),
				c: Number( td.dataset.col ),
			} );
		}
	}
	function autoScroll() {
		const grid = gridRef.current;
		const p = lastPoint.current;
		if ( ! dragRef.current || ! p || ! grid ) {
			frameRef.current = null;
			return;
		}
		const rect = grid.getBoundingClientRect();
		let dx = 0;
		let dy = 0;
		if ( p.x > rect.right - 32 ) {
			dx = 16;
		} else if ( p.x < rect.left + 54 ) {
			dx = -16;
		}
		if ( p.y > rect.bottom - 32 ) {
			dy = 14;
		} else if ( p.y < rect.top + 48 ) {
			dy = -14;
		}
		if ( dx || dy ) {
			grid.scrollLeft += dx;
			grid.scrollTop += dy;
			extendAt( p.x, p.y );
		}
		frameRef.current = view().requestAnimationFrame( autoScroll );
	}
	function startSelection( event: React.PointerEvent, r: number, c: number ) {
		if (
			event.button !== 0 ||
			( event.target as HTMLElement ).tagName === 'TEXTAREA'
		) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		if ( composingRef.current ) {
			inputRef.current?.blur();
		}
		const point = { r, c };
		const a = event.shiftKey ? selectionRef.current.a : point;
		choose( a, point );
		focusGrid();
		lastPoint.current = { x: event.clientX, y: event.clientY };
		// Touch scrolls with one finger; Shift+tap or the headers extend the selection.
		if ( event.pointerType !== 'touch' ) {
			dragRef.current = { a };
			gridRef.current?.setPointerCapture( event.pointerId );
			stopFrame();
			frameRef.current = view().requestAnimationFrame( autoScroll );
		}
	}
	function pointerMove( event: React.PointerEvent ) {
		const res = resizeRef.current;
		if ( res ) {
			event.preventDefault();
			const delta =
				( res.axis === 'col' ? event.clientX : event.clientY ) -
				res.start;
			const next = M.resize(
				res.base,
				res.axis,
				res.index,
				res.size + delta
			);
			dataRef.current = next;
			setPreview( next );
			setResizeInfo( {
				axis: res.axis,
				index: res.index,
				size: ( res.axis === 'col' ? next.widths : next.heights )[
					res.index
				],
				x: event.clientX,
				y: event.clientY,
			} );
			return;
		}
		if ( ! dragRef.current ) {
			return;
		}
		lastPoint.current = { x: event.clientX, y: event.clientY };
		extendAt( event.clientX, event.clientY );
	}
	function doubleClick( event: React.MouseEvent ) {
		const grid = gridRef.current;
		if (
			! grid ||
			( event.target as HTMLElement ).tagName === 'TEXTAREA'
		) {
			return;
		}
		const td = grid.ownerDocument
			.elementFromPoint( event.clientX, event.clientY )
			?.closest< HTMLElement >( '[data-nt-cell]' );
		if ( td && grid.contains( td ) ) {
			event.preventDefault();
			event.stopPropagation();
			choose( {
				r: Number( td.dataset.row ),
				c: Number( td.dataset.col ),
			} );
			beginEdit();
		}
	}
	function startResize(
		event: React.PointerEvent,
		axis: M.Axis,
		index: number
	) {
		if ( event.button !== 0 ) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		finishEditing();
		focusGrid();
		const d = dataRef.current;
		const size = ( axis === 'col' ? d.widths : d.heights )[ index ];
		resizeRef.current = {
			axis,
			index,
			base: d,
			start: axis === 'col' ? event.clientX : event.clientY,
			size,
		};
		setResizeInfo( {
			axis,
			index,
			size,
			x: event.clientX,
			y: event.clientY,
		} );
		gridRef.current?.setPointerCapture( event.pointerId );
	}
	const sizeLabel = ( axis: M.Axis, index: number ) =>
		axis === 'col'
			? M.columnName( index ) + __( '列の幅', 'wp-neco' )
			: index + 1 + __( '行目の高さ', 'wp-neco' );
	function resizeHandle( axis: M.Axis, index: number, value: number ) {
		const keys =
			axis === 'col'
				? [ 'ArrowLeft', 'ArrowRight' ]
				: [ 'ArrowUp', 'ArrowDown' ];
		// A focusable separator is an ARIA window splitter: arrow keys change the size.
		return (
			// eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
			<span
				className={ `nt-resize nt-resize-${ axis }` }
				role="separator"
				tabIndex={ 0 }
				aria-label={ sizeLabel( axis, index ) }
				aria-orientation={ axis === 'col' ? 'vertical' : 'horizontal' }
				aria-valuemin={ axis === 'col' ? 48 : 28 }
				aria-valuemax={ axis === 'col' ? 1200 : 800 }
				aria-valuenow={ value }
				onPointerDown={ ( e ) => startResize( e, axis, index ) }
				onDoubleClick={ ( e ) => {
					e.preventDefault();
					e.stopPropagation();
					apply(
						M.resize(
							dataRef.current,
							axis,
							index,
							axis === 'col' ? M.DEFAULT_WIDTH : M.DEFAULT_HEIGHT
						)
					);
				} }
				onKeyDown={ ( e ) => {
					if ( ! keys.includes( e.key ) ) {
						return;
					}
					e.preventDefault();
					e.stopPropagation();
					apply(
						M.resize(
							dataRef.current,
							axis,
							index,
							value + ( e.key === keys[ 0 ] ? -8 : 8 )
						)
					);
				} }
			/>
		);
	}

	function navigate( key: string, shift: boolean, tab = 0 ) {
		const d = dataRef.current;
		const s = selectionRef.current;
		const p = M.owner( d, shift ? s.b.r : s.a.r, shift ? s.b.c : s.a.c );
		let r = p.r;
		let c = p.c;
		if ( key === 'ArrowRight' ) {
			c += p.cell.colspan;
		} else if ( key === 'ArrowLeft' ) {
			c--;
		} else if ( key === 'ArrowDown' ) {
			r += p.cell.rowspan;
		} else if ( key === 'ArrowUp' ) {
			r--;
		}
		if ( tab ) {
			const cols = d.widths.length;
			const total = d.heights.length * cols;
			let index = p.r * cols + p.c;
			do {
				index += tab;
			} while (
				index >= 0 &&
				index < total &&
				! d.cells[ Math.floor( index / cols ) ][ index % cols ]
			);
			if ( index < 0 || index >= total ) {
				return;
			}
			r = Math.floor( index / cols );
			c = index % cols;
		}
		const next = {
			r: Math.max( 0, Math.min( r, d.heights.length - 1 ) ),
			c: Math.max( 0, Math.min( c, d.widths.length - 1 ) ),
		};
		const target = M.owner( d, next.r, next.c );
		const destination = shift ? next : { r: target.r, c: target.c };
		choose( shift ? s.a : destination, destination );
		focusGrid();
		gridRef.current
			?.querySelector(
				`[data-row="${ target.r }"][data-col="${ target.c }"]`
			)
			?.scrollIntoView( { block: 'nearest', inline: 'nearest' } );
	}
	function keyDown( e: React.KeyboardEvent ) {
		if ( e.target !== gridRef.current && e.target !== inputRef.current ) {
			return;
		}
		const mod = e.ctrlKey || e.metaKey;
		const key = e.key.toLowerCase();
		// WordPress undo/redo stays available while moving around the table.
		if (
			mod &&
			( key === 'z' || key === 'y' ) &&
			! editingRef.current &&
			! composingRef.current
		) {
			return;
		}
		e.stopPropagation();
		if (
			composingRef.current ||
			e.nativeEvent.isComposing ||
			e.keyCode === 229
		) {
			return;
		}
		if ( e.key === 'Enter' && Date.now() - compositionEnded.current < 50 ) {
			e.preventDefault();
			return;
		}
		const edit = editingRef.current;
		if ( edit && e.key === 'Enter' && e.altKey ) {
			e.preventDefault();
			const input = inputRef.current as HTMLTextAreaElement;
			input.setRangeText(
				'\n',
				input.selectionStart,
				input.selectionEnd,
				'end'
			);
			writeText( edit, input.value );
			return;
		}
		if ( mod && key === 'a' ) {
			if ( edit ) {
				return;
			}
			e.preventDefault();
			choose(
				{ r: 0, c: 0 },
				{ r: data.heights.length - 1, c: data.widths.length - 1 }
			);
			return;
		}
		if ( mod && key === 'b' ) {
			e.preventDefault();
			format( { bold: ! active.cell.bold } );
			return;
		}
		if ( mod && key === 'i' ) {
			e.preventDefault();
			format( { italic: ! chosen.every( ( x ) => x.cell.italic ) } );
			return;
		}
		if ( mod || e.altKey ) {
			return;
		}
		if ( e.key.startsWith( 'Arrow' ) ) {
			// While editing, Ctrl+arrow moves the text cursor (handled above by `mod`).
			e.preventDefault();
			finishEditing();
			navigate( e.key, e.shiftKey );
		} else if ( e.key === 'Tab' ) {
			e.preventDefault();
			finishEditing();
			navigate( '', false, e.shiftKey ? -1 : 1 );
		} else if ( e.key === 'F2' ) {
			e.preventDefault();
			beginEdit();
		} else if ( e.key === 'Enter' ) {
			if ( edit && e.shiftKey ) {
				return;
			}
			e.preventDefault();
			if ( edit ) {
				finishEditing();
				navigate( 'ArrowDown', false );
			} else {
				beginEdit();
			}
		} else if (
			( e.key === 'Delete' || e.key === 'Backspace' ) &&
			! edit
		) {
			e.preventDefault();
			format( { text: '' } );
		} else if ( e.key === 'Escape' ) {
			e.preventDefault();
			finishEditing( true );
			choose( selectionRef.current.a );
			focusGrid();
		} else if ( e.key.length === 1 && e.target === gridRef.current ) {
			e.preventDefault();
			beginEdit( e.key );
		}
	}
	function copy( e: React.ClipboardEvent, cut: boolean ) {
		if ( e.target === inputRef.current && editingRef.current ) {
			e.stopPropagation();
			return;
		}
		if (
			( e.target !== gridRef.current && e.target !== inputRef.current ) ||
			! e.clipboardData
		) {
			return;
		}
		e.preventDefault();
		e.stopPropagation();
		e.clipboardData.setData(
			'text/plain',
			M.copy( dataRef.current, currentBox() )
		);
		if ( cut ) {
			format( { text: '' } );
		}
	}
	function paste( e: React.ClipboardEvent ) {
		if ( e.target === inputRef.current && editingRef.current ) {
			e.stopPropagation();
			return;
		}
		if (
			( e.target !== gridRef.current && e.target !== inputRef.current ) ||
			! e.clipboardData
		) {
			return;
		}
		e.preventDefault();
		e.stopPropagation();
		try {
			const text = e.clipboardData.getData( 'text/plain' );
			if ( text.length > 2000000 ) {
				throw new Error( 'PASTE_LIMIT' );
			}
			const matrix = M.parseTSV( text );
			const b = currentBox();
			if ( matrix.length === 1 && matrix[ 0 ].length === 1 ) {
				format( { text: matrix[ 0 ][ 0 ] } );
				return;
			}
			apply( M.paste( dataRef.current, { r: b.r0, c: b.c0 }, matrix ) );
			choose(
				{ r: b.r0, c: b.c0 },
				{
					r: b.r0 + matrix.length - 1,
					c:
						b.c0 +
						Math.max( ...matrix.map( ( row ) => row.length ) ) -
						1,
				}
			);
		} catch {
			setMessage(
				__(
					'貼り付けできませんでした。上限は200行・50列、クリップボードは2MBです。',
					'wp-neco'
				)
			);
		}
	}
	function structure(
		axis: M.Axis,
		action: 'insert' | 'remove',
		after = false
	) {
		const b = currentBox();
		const d = dataRef.current;
		const start = axis === 'row' ? b.r0 : b.c0;
		const end = axis === 'row' ? b.r1 : b.c1;
		const next =
			action === 'insert'
				? M.insert( d, axis, after ? end + 1 : start )
				: M.remove( d, axis, start, end - start + 1 );
		apply( next );
		choose( {
			r: Math.min( b.r0, next.heights.length - 1 ),
			c: Math.min( b.c0, next.widths.length - 1 ),
		} );
		focusGrid();
	}

	const button = (
		label: string,
		onClick: () => void,
		options: {
			active?: boolean;
			disabled?: boolean;
			content?: any;
			className?: string;
		} = {}
	) => (
		<button
			key={ label }
			type="button"
			className={ [
				'nt-button',
				options.className,
				options.active ? 'is-active' : '',
			]
				.filter( Boolean )
				.join( ' ' ) }
			title={ label }
			aria-label={ label }
			aria-pressed={ options.active }
			disabled={ options.disabled }
			onMouseDown={ ( e ) => e.preventDefault() }
			onClick={ onClick }
		>
			{ options.content ?? label }
		</button>
	);

	function colorControl( key: 'bg' | 'color', label: string ) {
		const mixed = chosen.some(
			( x ) => x.cell[ key ] !== active.cell[ key ]
		);
		const current = toHex( active.cell[ key ], palette );
		return (
			<Dropdown
				className="nt-color-control"
				popoverProps={ { placement: 'bottom-start' } }
				renderToggle={ ( { isOpen, onToggle }: any ) => (
					<button
						type="button"
						className="nt-button nt-color-toggle"
						aria-expanded={ isOpen }
						aria-label={
							mixed
								? label +
								  __(
										'（複数の色が選択されています）',
										'wp-neco'
								  )
								: label
						}
						title={ label }
						onMouseDown={ ( e ) => e.preventDefault() }
						onClick={ onToggle }
					>
						<span
							className={
								'nt-swatch' + ( current ? '' : ' is-empty' )
							}
							style={ { background: current } }
							aria-hidden="true"
						/>
						{ label }
					</button>
				) }
				renderContent={ () => (
					<div className="nt-color-popover">
						<ColorPalette
							colors={ palette }
							value={ current }
							onChange={ ( hex?: string ) =>
								format( { [ key ]: toStored( hex, palette ) } )
							}
						/>
					</div>
				) }
			/>
		);
	}

	const blockProps = useBlockProps( {
		className: 'nt-editor',
		style: { width: width + 40 },
	} );
	const selectAll = () => {
		choose(
			{ r: 0, c: 0 },
			{ r: data.heights.length - 1, c: data.widths.length - 1 }
		);
		focusGrid();
	};
	const resizeDoc = gridRef.current?.ownerDocument;

	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'テーブル設定', 'wp-neco' ) }>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '先頭行を見出しにする', 'wp-neco' ) }
						help={ __(
							'結合した見出しは列グループとして出力します。',
							'wp-neco'
						) }
						checked={ attributes.headerRow }
						onChange={ ( headerRow: boolean ) =>
							setAttributes( { headerRow } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '先頭列を見出しにする', 'wp-neco' ) }
						help={ __(
							'各行の見出し（scope="row"）として出力します。',
							'wp-neco'
						) }
						checked={ attributes.headerColumn }
						onChange={ ( headerColumn: boolean ) =>
							setAttributes( { headerColumn } )
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'キャプション', 'wp-neco' ) }
						value={ attributes.caption }
						onChange={ ( caption: string ) =>
							setAttributes( { caption } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'キャプションの位置', 'wp-neco' ) }
						value={ attributes.captionPosition }
						options={ [
							{
								value: 'bottom',
								label: __( '表の下', 'wp-neco' ),
							},
							{ value: 'top', label: __( '表の上', 'wp-neco' ) },
						] }
						onChange={ ( captionPosition: string ) =>
							setAttributes( { captionPosition } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'スマホでの表示', 'wp-neco' ) }
						help={
							attributes.mobileLayout === 'cards' &&
							! attributes.headerRow
								? __(
										'カード表示では先頭行の見出しを各項目の名前に使います。「先頭行を見出しにする」をオンにしてください。',
										'wp-neco'
								  )
								: __(
										'画面幅781px以下での表示です。',
										'wp-neco'
								  )
						}
						value={ attributes.mobileLayout || 'scroll' }
						options={ [
							{
								value: 'scroll',
								label: __( '横にスクロール', 'wp-neco' ),
							},
							{
								value: 'cards',
								label: __(
									'行ごとのカード（見出しを項目名に表示）',
									'wp-neco'
								),
							},
						] }
						onChange={ ( mobileLayout: string ) =>
							setAttributes( { mobileLayout } )
						}
					/>
					<p className="nt-limits">
						{ __(
							'最大200行・50列。行の高さは最小の高さで、文字が多いと内容に合わせて広がります。',
							'wp-neco'
						) }
					</p>
				</PanelBody>
				<PanelBody
					title={ __( 'CSV（読み込み・書き出し）', 'wp-neco' ) }
					initialOpen={ false }
				>
					<p className="nt-limits">
						{ __(
							'CSV を読み込むと表の内容を置き換えます（取り消しで戻せます）。文字コードは UTF-8 です。',
							'wp-neco'
						) }
					</p>
					<div className="nt-csv">
						<label
							htmlFor={ `neco-csv-${ clientId }` }
							className="components-button is-secondary nt-csv__import"
						>
							{ __( 'CSV を読み込む', 'wp-neco' ) }
							<input
								type="file"
								id={ `neco-csv-${ clientId }` }
								accept=".csv,text/csv"
								className="screen-reader-text"
								onChange={ ( event ) => {
									const file =
										event.currentTarget.files?.[ 0 ];
									event.currentTarget.value = '';
									if ( ! file ) {
										return;
									}
									if ( file.size > 2 * 1024 * 1024 ) {
										setCsvError(
											__(
												'ファイルが大きすぎます（2MB まで）。',
												'wp-neco'
											)
										);
										return;
									}
									file.text().then( ( text ) => {
										try {
											const rows = csvRows( text );
											setAttributes( {
												data: M.paste(
													M.create(
														rows.length,
														rows[ 0 ].length
													),
													{ r: 0, c: 0 },
													rows
												),
											} );
											setCsvError( '' );
										} catch ( error: any ) {
											setCsvError(
												error?.message ===
													'IMPORT_LIMIT'
													? __(
															'行数または列数が上限（200行・50列）を超えています。',
															'wp-neco'
													  )
													: __(
															'CSV を読み込めませんでした。',
															'wp-neco'
													  )
											);
										}
									} );
								} }
							/>
						</label>
						<Button
							variant="secondary"
							onClick={ () => {
								const blob = new window.Blob(
									[ toCSV( data ) ],
									{ type: 'text/csv;charset=utf-8' }
								);
								const url = URL.createObjectURL( blob );
								const link = document.createElement( 'a' );
								link.href = url;
								link.download = `${
									attributes.caption || 'table'
								}.csv`;
								link.click();
								window.setTimeout(
									() => URL.revokeObjectURL( url ),
									1000
								);
							} }
						>
							{ __( 'CSV を書き出す', 'wp-neco' ) }
						</Button>
					</div>
					{ csvError && (
						<p className="nt-csv__error" role="alert">
							{ csvError }
						</p>
					) }
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				<div className="nt-topbar">
					<span className="nt-brand">
						{ __( 'WP-NECO テーブル', 'wp-neco' ) }
					</span>
					<span className="nt-dimensions">
						{ data.heights.length +
							__( '行', 'wp-neco' ) +
							' × ' +
							data.widths.length +
							__( '列', 'wp-neco' ) }
					</span>
				</div>
				<div
					className="nt-toolbar"
					role="group"
					aria-label={ __( 'セルの書式', 'wp-neco' ) }
				>
					{ button(
						__( 'セルを結合', 'wp-neco' ),
						() => {
							try {
								apply(
									M.merge( dataRef.current, currentBox() )
								);
								focusGrid();
							} catch {
								setMessage(
									__(
										'結合後の文字数が20,000文字を超えるため結合できません。文字数を減らしてからお試しください。',
										'wp-neco'
									)
								);
							}
						},
						{ disabled: chosen.length < 2 }
					) }
					{ button(
						__( '結合を解除', 'wp-neco' ),
						() => {
							apply( M.split( dataRef.current, currentBox() ) );
							focusGrid();
						},
						{ disabled: ! hasMerge }
					) }
					<span className="nt-divider" aria-hidden="true" />
					{ colorControl( 'bg', __( '背景色', 'wp-neco' ) ) }
					{ colorControl( 'color', __( '文字色', 'wp-neco' ) ) }
				</div>
				<div
					className="nt-toolbar"
					role="group"
					aria-label={ __( '文字と配置', 'wp-neco' ) }
				>
					<FontSizeControl
						value={ active.cell.fontSize }
						mixed={ chosen.some(
							( x ) => x.cell.fontSize !== active.cell.fontSize
						) }
						selectionKey={ rangeName }
						onChange={ ( fontSize: number ) =>
							format( { fontSize } )
						}
						onDone={ focusGrid }
					/>
					<span className="nt-divider" aria-hidden="true" />
					{ button(
						__( '太字', 'wp-neco' ),
						() => format( { bold: ! active.cell.bold } ),
						{
							active: active.cell.bold,
							content: <strong>B</strong>,
						}
					) }
					{ button(
						__( '斜体', 'wp-neco' ),
						() =>
							format( {
								italic: ! chosen.every(
									( x ) => x.cell.italic
								),
							} ),
						{
							active: chosen.every( ( x ) => x.cell.italic ),
							content: <em>I</em>,
						}
					) }
					<span className="nt-divider" aria-hidden="true" />
					{ ( [ 'left', 'center', 'right' ] as M.Align[] ).map(
						( align, i ) =>
							button(
								[
									__( '左揃え', 'wp-neco' ),
									__( '中央揃え', 'wp-neco' ),
									__( '右揃え', 'wp-neco' ),
								][ i ],
								() => format( { align } ),
								{
									active: active.cell.align === align,
									className: `nt-align-${ align }`,
									content: (
										<span
											className="nt-align-icon"
											aria-hidden="true"
										>
											<i />
											<i />
											<i />
										</span>
									),
								}
							)
					) }
					<span className="nt-divider" aria-hidden="true" />
					{ ( [ 'top', 'middle', 'bottom' ] as M.VAlign[] ).map(
						( vAlign, i ) =>
							button(
								[
									__( '上揃え', 'wp-neco' ),
									__( '上下中央揃え', 'wp-neco' ),
									__( '下揃え', 'wp-neco' ),
								][ i ],
								() => format( { vAlign } ),
								{
									active: chosen.every(
										( x ) => x.cell.vAlign === vAlign
									),
									className: `nt-valign-${ vAlign }`,
									content: (
										<span
											className="nt-valign-icon"
											aria-hidden="true"
										>
											<i />
											<i />
										</span>
									),
								}
							)
					) }
				</div>
				<div
					className="nt-structure"
					role="group"
					aria-label={ __( '行と列の操作', 'wp-neco' ) }
				>
					{ button(
						__( '上に行', 'wp-neco' ),
						() => structure( 'row', 'insert' ),
						{ disabled: data.heights.length >= M.MAX_ROWS }
					) }
					{ button(
						__( '下に行', 'wp-neco' ),
						() => structure( 'row', 'insert', true ),
						{ disabled: data.heights.length >= M.MAX_ROWS }
					) }
					{ button(
						__( '左に列', 'wp-neco' ),
						() => structure( 'col', 'insert' ),
						{ disabled: data.widths.length >= M.MAX_COLS }
					) }
					{ button(
						__( '右に列', 'wp-neco' ),
						() => structure( 'col', 'insert', true ),
						{ disabled: data.widths.length >= M.MAX_COLS }
					) }
					<span className="nt-divider" aria-hidden="true" />
					{ button(
						__( '選択行を削除', 'wp-neco' ),
						() => structure( 'row', 'remove' ),
						{ disabled: box.r1 - box.r0 + 1 >= data.heights.length }
					) }
					{ button(
						__( '選択列を削除', 'wp-neco' ),
						() => structure( 'col', 'remove' ),
						{ disabled: box.c1 - box.c0 + 1 >= data.widths.length }
					) }
				</div>
				<div className="nt-formula">
					<output
						className="nt-address"
						aria-label={ __( '選択範囲', 'wp-neco' ) }
					>
						{ rangeName }
					</output>
					<span className="nt-formula-label" aria-hidden="true">
						fx
					</span>
					<input
						type="text"
						aria-label={ __( 'アクティブセルの内容', 'wp-neco' ) }
						value={ active.cell.text }
						maxLength={ M.MAX_TEXT }
						placeholder={ __( 'セルの内容を入力…', 'wp-neco' ) }
						onChange={ ( e ) => {
							const x = M.owner(
								dataRef.current,
								selectionRef.current.a.r,
								selectionRef.current.a.c
							);
							apply(
								M.patch(
									dataRef.current,
									M.range( dataRef.current, x ),
									{ text: e.target.value }
								)
							);
						} }
						onKeyDownCapture={ ( e ) => {
							e.stopPropagation();
							if (
								e.nativeEvent.isComposing ||
								e.keyCode === 229
							) {
								return;
							}
							if ( e.key === 'Enter' ) {
								e.preventDefault();
								focusGrid();
							}
						} }
					/>
				</div>
				{ /* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */ }
				<div
					className="nt-grid-scroll"
					ref={ gridRef }
					tabIndex={ 0 }
					role="group"
					aria-roledescription={ __( '編集可能な表', 'wp-neco' ) }
					aria-label={ __( 'テーブルの編集', 'wp-neco' ) }
					aria-describedby={ helpId.current }
					onPointerMove={ pointerMove }
					onPointerUp={ finishPointer }
					onLostPointerCapture={ finishPointer }
					onDoubleClick={ doubleClick }
					onFocus={ ( e ) => {
						if ( e.target === gridRef.current ) {
							focusGrid();
						}
					} }
					onKeyDownCapture={ keyDown }
					onCopy={ ( e ) => copy( e, false ) }
					onCut={ ( e ) => copy( e, true ) }
					onPaste={ paste }
				>
					<table
						className="nt-grid"
						role="grid"
						aria-label={
							attributes.caption || __( 'テーブル', 'wp-neco' )
						}
						aria-rowcount={ data.heights.length + 1 }
						aria-colcount={ data.widths.length + 1 }
						style={ { width: width + 38, minWidth: width + 38 } }
					>
						<colgroup>
							<col style={ { width: 38 } } />
							{ data.widths.map( ( w, c ) => (
								<col key={ c } style={ { width: w } } />
							) ) }
						</colgroup>
						<thead>
							<tr>
								<th className="nt-corner">
									{ button(
										__( 'すべてのセルを選択', 'wp-neco' ),
										selectAll,
										{ content: '◢' }
									) }
								</th>
								{ data.widths.map( ( w, c ) => (
									<th
										key={ c }
										className="nt-col-heading"
										scope="col"
									>
										<button
											type="button"
											aria-label={
												M.columnName( c ) +
												__( '列を選択', 'wp-neco' )
											}
											onClick={ ( e ) => {
												choose(
													e.shiftKey
														? {
																r: 0,
																c: selectionRef
																	.current.a
																	.c,
														  }
														: { r: 0, c },
													{
														r:
															data.heights
																.length - 1,
														c,
													}
												);
												focusGrid();
											} }
										>
											{ M.columnName( c ) }
										</button>
										{ resizeHandle( 'col', c, w ) }
									</th>
								) ) }
							</tr>
						</thead>
						<tbody>
							{ data.cells.map( ( row, r ) => (
								<tr
									key={ r }
									style={ { height: data.heights[ r ] } }
								>
									<th className="nt-row-heading" scope="row">
										<button
											type="button"
											aria-label={
												r +
												1 +
												__( '行目を選択', 'wp-neco' )
											}
											onClick={ ( e ) => {
												choose(
													e.shiftKey
														? {
																r: selectionRef
																	.current.a
																	.r,
																c: 0,
														  }
														: { r, c: 0 },
													{
														r,
														c:
															data.widths.length -
															1,
													}
												);
												focusGrid();
											} }
										>
											{ r + 1 }
										</button>
										{ resizeHandle(
											'row',
											r,
											data.heights[ r ]
										) }
									</th>
									{ row.map( ( x, c ) => {
										if ( ! x ) {
											return null;
										}
										const isSelected =
											r <= box.r1 &&
											r + x.rowspan - 1 >= box.r0 &&
											c <= box.c1 &&
											c + x.colspan - 1 >= box.c0;
										const isHeader =
											( attributes.headerRow &&
												r === 0 ) ||
											( attributes.headerColumn &&
												c === 0 );
										const classes = [
											'nt-cell',
											isSelected ? 'is-selected' : '',
											active.r === r && active.c === c
												? 'is-current'
												: '',
											isHeader ? 'is-header' : '',
											isSelected && r === box.r0
												? 'nt-edge-top'
												: '',
											isSelected && c === box.c0
												? 'nt-edge-left'
												: '',
											isSelected &&
											r + x.rowspan - 1 === box.r1
												? 'nt-edge-bottom'
												: '',
											isSelected &&
											c + x.colspan - 1 === box.c1
												? 'nt-edge-right'
												: '',
										]
											.filter( Boolean )
											.join( ' ' );
										return (
											<td
												key={ c }
												className={ classes }
												rowSpan={ x.rowspan }
												colSpan={ x.colspan }
												style={ cellStyle( x ) }
												data-nt-cell
												data-row={ r }
												data-col={ c }
												role="gridcell"
												aria-selected={ isSelected }
												aria-label={
													address( { r, c } ) +
													( x.text
														? ': ' + x.text
														: '' )
												}
												onPointerDown={ ( e ) =>
													startSelection( e, r, c )
												}
											>
												<div className="nt-cell-value">
													{ x.text || ' ' }
												</div>
											</td>
										);
									} ) }
								</tr>
							) ) }
						</tbody>
					</table>
					<textarea
						ref={ inputRef }
						className={
							'nt-cell-input' + ( editing ? ' is-editing' : '' )
						}
						defaultValue=""
						maxLength={ M.MAX_TEXT }
						tabIndex={ -1 }
						aria-label={
							address( active ) + __( 'を編集', 'wp-neco' )
						}
						aria-describedby={ helpId.current }
						onInput={ ( e ) => {
							e.stopPropagation();
							startNativeEdit();
							if (
								! composingRef.current &&
								! ( e.nativeEvent as InputEvent ).isComposing
							) {
								writeText(
									editingRef.current as M.Point,
									e.currentTarget.value
								);
							}
						} }
						onBlur={ () => finishEditing() }
						onBeforeInputCapture={ ( e ) => e.stopPropagation() }
						onCompositionStartCapture={ ( e ) => {
							e.stopPropagation();
							composingRef.current = true;
							startNativeEdit();
							compositionCell.current = editingRef.current;
						} }
						onCompositionUpdateCapture={ ( e ) =>
							e.stopPropagation()
						}
						onCompositionEndCapture={ ( e ) => {
							e.stopPropagation();
							composingRef.current = false;
							compositionEnded.current = Date.now();
							const point =
								compositionCell.current || editingRef.current;
							if ( point ) {
								writeText( point, e.currentTarget.value );
							}
							compositionCell.current = null;
							if ( ! editingRef.current ) {
								e.currentTarget.value = '';
							}
						} }
					/>
				</div>
				<div className="nt-status">
					<span aria-live="polite">
						{ rangeName +
							' · ' +
							chosen.length +
							__( 'セルを選択', 'wp-neco' ) }
					</span>
					<span>
						{ resizeInfo
							? ( resizeInfo.axis === 'col'
									? __( '列幅', 'wp-neco' )
									: __( '行の高さ', 'wp-neco' ) ) +
							  ': ' +
							  resizeInfo.size +
							  ' px'
							: __(
									'列・行見出しの境界をドラッグしてサイズ変更',
									'wp-neco'
							  ) }
					</span>
				</div>
				{ message && (
					<p className="nt-notice" role="alert">
						{ message }
					</p>
				) }
				<p className="nt-help" id={ helpId.current }>
					{ __(
						'ドラッグで範囲選択 / Shift＋クリック・矢印で拡張 / ダブルクリック・Enterで編集 / Alt＋Enterで改行 / Ctrl・⌘＋C/Vでコピー・貼り付け',
						'wp-neco'
					) }
				</p>
			</div>
			{ resizeInfo &&
				resizeDoc &&
				createPortal(
					<output
						className="nt-resize-feedback"
						aria-label={ __( 'サイズ変更中', 'wp-neco' ) }
						style={ {
							left: Math.max(
								4,
								Math.min(
									resizeInfo.x + 14,
									( resizeDoc.defaultView as Window )
										.innerWidth - 160
								)
							),
							top: Math.max(
								4,
								Math.min(
									resizeInfo.y + 14,
									( resizeDoc.defaultView as Window )
										.innerHeight - 44
								)
							),
						} }
					>
						{ sizeLabel( resizeInfo.axis, resizeInfo.index ) +
							': ' +
							resizeInfo.size +
							' px' }
					</output>,
					resizeDoc.body
				) }
		</>
	);
}
