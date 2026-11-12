/**
 * Helpers carried over from HTML-NE (D-09): flexbox and gradient generators, a colour picker
 * and a list of the classes / ids used in the block, each inserting CSS at the cursor.
 */
import { __ } from '@wordpress/i18n';
import { useState } from '@wordpress/element';
import {
	Button,
	ColorPicker,
	Dropdown,
	RangeControl,
	SelectControl,
	TextControl,
} from '@wordpress/components';
import type { Editor } from './code-field';

export function flexCss( options: {
	direction: string;
	justify: string;
	align: string;
	wrap: boolean;
	gap: string;
} ): string {
	return [
		'display: flex;',
		`flex-direction: ${ options.direction };`,
		`justify-content: ${ options.justify };`,
		`align-items: ${ options.align };`,
		options.wrap ? 'flex-wrap: wrap;' : '',
		options.gap ? `gap: ${ options.gap };` : '',
	]
		.filter( Boolean )
		.join( '\n' );
}

export function gradientCss( options: {
	type: string;
	angle: number;
	from: string;
	to: string;
} ): string {
	return options.type === 'radial'
		? `background: radial-gradient(circle, ${ options.from }, ${ options.to });`
		: `background: linear-gradient(${ options.angle }deg, ${ options.from }, ${ options.to });`;
}

function FlexGenerator( { onInsert }: { onInsert: ( css: string ) => void } ) {
	const [ options, setOptions ] = useState( {
		direction: 'row',
		justify: 'flex-start',
		align: 'stretch',
		wrap: true,
		gap: '1rem',
	} );
	const set = ( patch: Partial< typeof options > ) =>
		setOptions( { ...options, ...patch } );
	const select = (
		label: string,
		key: 'direction' | 'justify' | 'align',
		values: string[]
	) => (
		<SelectControl
			__nextHasNoMarginBottom
			__next40pxDefaultSize
			label={ label }
			value={ options[ key ] }
			options={ values.map( ( value ) => ( { value, label: value } ) ) }
			onChange={ ( value: string ) => set( { [ key ]: value } ) }
		/>
	);
	return (
		<div className="neco-code-helper">
			{ select( __( '並べる向き', 'wp-neco' ), 'direction', [
				'row',
				'row-reverse',
				'column',
				'column-reverse',
			] ) }
			{ select( __( '主軸の揃え', 'wp-neco' ), 'justify', [
				'flex-start',
				'center',
				'flex-end',
				'space-between',
				'space-around',
				'space-evenly',
			] ) }
			{ select( __( '交差軸の揃え', 'wp-neco' ), 'align', [
				'stretch',
				'flex-start',
				'center',
				'flex-end',
				'baseline',
			] ) }
			<SelectControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( '折り返し', 'wp-neco' ) }
				value={ options.wrap ? 'wrap' : 'nowrap' }
				options={ [
					{ value: 'wrap', label: 'wrap' },
					{ value: 'nowrap', label: 'nowrap' },
				] }
				onChange={ ( value: string ) =>
					set( { wrap: value === 'wrap' } )
				}
			/>
			<TextControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( '間隔（gap）', 'wp-neco' ) }
				value={ options.gap }
				onChange={ ( gap: string ) => set( { gap } ) }
			/>
			<pre className="neco-code-helper__preview">
				{ flexCss( options ) }
			</pre>
			<Button
				variant="primary"
				onClick={ () => onInsert( flexCss( options ) ) }
			>
				{ __( '挿入', 'wp-neco' ) }
			</Button>
		</div>
	);
}

function GradientGenerator( {
	onInsert,
}: {
	onInsert: ( css: string ) => void;
} ) {
	const [ options, setOptions ] = useState< {
		type: string;
		angle: number;
		from: string;
		to: string;
	} >( {
		type: 'linear',
		angle: 135,
		from: '#0f6b5c',
		to: '#f0b849',
	} );
	const set = ( patch: Partial< typeof options > ) =>
		setOptions( { ...options, ...patch } );
	return (
		<div className="neco-code-helper">
			<SelectControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( '種類', 'wp-neco' ) }
				value={ options.type as 'linear' | 'radial' }
				options={ [
					{ value: 'linear', label: __( '直線', 'wp-neco' ) },
					{ value: 'radial', label: __( '円形', 'wp-neco' ) },
				] }
				onChange={ ( type: string ) => set( { type } ) }
			/>
			{ options.type === 'linear' && (
				<RangeControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '角度', 'wp-neco' ) }
					min={ 0 }
					max={ 360 }
					value={ options.angle }
					onChange={ ( angle?: number ) =>
						set( { angle: angle ?? 0 } )
					}
				/>
			) }
			<TextControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( '開始色', 'wp-neco' ) }
				value={ options.from }
				onChange={ ( from: string ) => set( { from } ) }
			/>
			<TextControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( '終了色', 'wp-neco' ) }
				value={ options.to }
				onChange={ ( to: string ) => set( { to } ) }
			/>
			<div
				className="neco-code-helper__swatch"
				style={ {
					background: gradientCss( options )
						.replace( /^background:\s*/, '' )
						.replace( /;$/, '' ),
				} }
			/>
			<Button
				variant="primary"
				onClick={ () => onInsert( gradientCss( options ) ) }
			>
				{ __( '挿入', 'wp-neco' ) }
			</Button>
		</div>
	);
}

function ColorInsert( { onInsert }: { onInsert: ( css: string ) => void } ) {
	const [ color, setColor ] = useState( '#0f6b5c' );
	return (
		<div className="neco-code-helper">
			<ColorPicker color={ color } onChange={ setColor } enableAlpha />
			<Button variant="primary" onClick={ () => onInsert( color ) }>
				{ __( '色を挿入', 'wp-neco' ) }
			</Button>
		</div>
	);
}

function SelectorList( {
	element,
	onInsert,
}: {
	element: () => Element | null;
	onInsert: ( css: string ) => void;
} ) {
	const root = element();
	const found = new Set< string >();
	root?.querySelectorAll( '[class], [id]' ).forEach( ( node ) => {
		node.classList.forEach( ( name ) => {
			if (
				! /^(block-editor|is-|has-|wp-container|rich-text|components)/.test(
					name
				)
			) {
				found.add( `.${ name }` );
			}
		} );
		if ( node.id && ! node.id.startsWith( 'block-' ) ) {
			found.add( `#${ node.id }` );
		}
	} );
	const list = [ ...found ].slice( 0, 60 );
	return (
		<div className="neco-code-helper neco-code-helper--list">
			{ ! list.length && (
				<p>{ __( 'class・id が見つかりません。', 'wp-neco' ) }</p>
			) }
			{ list.map( ( selector ) => (
				<Button
					key={ selector }
					variant="tertiary"
					size="small"
					onClick={ () => onInsert( `\n& ${ selector } {\n\t\n}\n` ) }
				>
					{ selector }
				</Button>
			) ) }
		</div>
	);
}

export function Helpers( {
	editor,
	element,
}: {
	editor: Editor | null;
	element?: () => Element | null;
} ) {
	const insert = ( css: string ) => editor?.insert( css );
	const tool = (
		label: string,
		render: ( close: () => void ) => JSX.Element
	) => (
		<Dropdown
			popoverProps={ { placement: 'left-start' } }
			renderToggle={ ( { isOpen, onToggle } ) => (
				<Button
					variant="secondary"
					size="small"
					aria-expanded={ isOpen }
					onClick={ onToggle }
				>
					{ label }
				</Button>
			) }
			renderContent={ ( { onClose } ) => render( onClose ) }
		/>
	);
	return (
		<div className="neco-code-helpers">
			{ tool( __( 'Flex', 'wp-neco' ), ( close ) => (
				<FlexGenerator
					onInsert={ ( css ) => {
						insert( css );
						close();
					} }
				/>
			) ) }
			{ tool( __( 'グラデーション', 'wp-neco' ), ( close ) => (
				<GradientGenerator
					onInsert={ ( css ) => {
						insert( css );
						close();
					} }
				/>
			) ) }
			{ tool( __( '色', 'wp-neco' ), ( close ) => (
				<ColorInsert
					onInsert={ ( css ) => {
						insert( css );
						close();
					} }
				/>
			) ) }
			{ element &&
				tool( __( 'class・id', 'wp-neco' ), ( close ) => (
					<SelectorList
						element={ element }
						onInsert={ ( css ) => {
							insert( css );
							close();
						} }
					/>
				) ) }
		</div>
	);
}
