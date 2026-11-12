/**
 * CSS editor field: WordPress's bundled CodeMirror (D-21) with a plain textarea fallback.
 * Alt + mouse wheel over a number changes it (Shift: by 10, Ctrl: by 0.1), as in HTML-NE.
 */
import { useEffect, useRef } from '@wordpress/element';

export interface Editor {
	insert: ( text: string ) => void;
	focus: () => void;
}

interface Props {
	value: string;
	onChange: ( value: string ) => void;
	label: string;
	onReady?: ( editor: Editor ) => void;
	minHeight?: number;
}

const config = ( window as any ).necoCode || {};

/**
 * New text with the number at an offset changed by delta, or null when there is no number.
 *
 * @param text   Text.
 * @param offset Character offset of the pointer.
 * @param delta  Change.
 */
export function nudgeNumber(
	text: string,
	offset: number,
	delta: number
): { text: string; start: number; end: number } | null {
	const re = /-?\d*\.?\d+/g;
	let match: RegExpExecArray | null;
	while ( ( match = re.exec( text ) ) ) {
		const start = match.index;
		const end = start + match[ 0 ].length;
		if ( offset >= start && offset <= end ) {
			const decimals = Math.max(
				( match[ 0 ].split( '.' )[ 1 ] || '' ).length,
				Math.abs( delta ) < 1 ? 1 : 0
			);
			const next = ( parseFloat( match[ 0 ] ) + delta ).toFixed(
				decimals
			);
			const replaced = String( parseFloat( next ) );
			return {
				text: text.slice( 0, start ) + replaced + text.slice( end ),
				start,
				end: start + replaced.length,
			};
		}
	}
	return null;
}

function step( event: WheelEvent ): number {
	let amount = 1;
	if ( event.shiftKey ) {
		amount = 10;
	} else if ( event.ctrlKey || event.metaKey ) {
		amount = 0.1;
	}
	return event.deltaY < 0 ? amount : -amount;
}

export function CodeField( {
	value,
	onChange,
	label,
	onReady,
	minHeight = 160,
}: Props ) {
	const textarea = useRef< HTMLTextAreaElement | null >( null );
	const cm = useRef< any >( null );
	const latest = useRef( onChange );
	latest.current = onChange;

	useEffect( () => {
		const node = textarea.current;
		const codeEditor = ( window as any ).wp?.codeEditor;
		if ( ! node ) {
			return;
		}
		if ( codeEditor && config.codeMirror ) {
			const instance = codeEditor.initialize(
				node,
				config.codeMirror
			).codemirror;
			cm.current = instance;
			instance.setSize( null, 'auto' );
			instance.getWrapperElement().style.minHeight = `${ minHeight }px`;
			instance.on( 'change', ( editor: any ) =>
				latest.current( editor.getValue() )
			);
			instance.getWrapperElement().addEventListener(
				'wheel',
				( event: WheelEvent ) => {
					if ( ! event.altKey ) {
						return;
					}
					const pos = instance.coordsChar( {
						left: event.clientX,
						top: event.clientY,
					} );
					const line = instance.getLine( pos.line ) || '';
					const result = nudgeNumber( line, pos.ch, step( event ) );
					if ( result ) {
						event.preventDefault();
						instance.replaceRange(
							result.text,
							{ line: pos.line, ch: 0 },
							{ line: pos.line, ch: line.length }
						);
					}
				},
				{ passive: false }
			);
			onReady?.( {
				insert: ( text ) => {
					instance.replaceSelection( text );
					instance.focus();
				},
				focus: () => instance.focus(),
			} );
			return () => instance.toTextArea();
		}
		const onWheel = ( event: WheelEvent ) => {
			if ( ! event.altKey ) {
				return;
			}
			const result = nudgeNumber(
				node.value,
				node.selectionStart,
				step( event )
			);
			if ( result ) {
				event.preventDefault();
				latest.current( result.text );
			}
		};
		node.addEventListener( 'wheel', onWheel, { passive: false } );
		onReady?.( {
			insert: ( text ) => {
				const start = node.selectionStart;
				const next =
					node.value.slice( 0, start ) +
					text +
					node.value.slice( node.selectionEnd );
				latest.current( next );
				node.focus();
			},
			focus: () => node.focus(),
		} );
		return () => node.removeEventListener( 'wheel', onWheel );
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	// Outside changes (history restore, helpers) are pushed into CodeMirror.
	useEffect( () => {
		const instance = cm.current;
		if ( instance && instance.getValue() !== value ) {
			const cursor = instance.getCursor();
			instance.setValue( value );
			instance.setCursor( cursor );
		}
	}, [ value ] );

	return (
		<div className="neco-code-field">
			<textarea
				ref={ textarea }
				aria-label={ label }
				className="neco-code-field__textarea"
				spellCheck={ false }
				value={ value }
				onChange={ ( event ) => onChange( event.target.value ) }
				style={ { minHeight } }
			/>
		</div>
	);
}
