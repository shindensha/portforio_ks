/**
 * WP-NECO シミュレーター (neco/calculator) — inputs and results computed from formulas
 * (see ../shared/expr.ts; no eval). Results update as the visitor types.
 */
import { __, sprintf } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	InspectorControls,
	RichText,
	useBlockProps,
} from '@wordpress/block-editor';
import {
	Button,
	Notice,
	PanelBody,
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { useMemo, useState } from '@wordpress/element';
import { compile, evaluate, formatNumber, FormulaError } from '../shared/expr';
import metadata from './block.json';
import './style.css';

interface Input {
	key: string;
	label: string;
	type: 'number' | 'range' | 'select';
	default: number;
	min?: number;
	max?: number;
	step?: number;
	suffix?: string;
	options?: Array< { label: string; value: number } >;
}
interface Output {
	label: string;
	formula: string;
	decimals: number;
	prefix: string;
	suffix: string;
	emphasis?: boolean;
}

function defaults( inputs: Input[] ): Record< string, number > {
	return Object.fromEntries(
		inputs.map( ( i ) => [ i.key, Number( i.default ) || 0 ] )
	);
}

function formulaProblem( formula: string, inputs: Input[] ): string {
	try {
		compile( formula )( defaults( inputs ) );
		return '';
	} catch ( e ) {
		return e instanceof FormulaError ? e.message : String( e );
	}
}

function Field( {
	input,
	value,
	onChange,
	saving = false,
}: {
	input: Input;
	value?: number;
	onChange?: ( v: number ) => void;
	saving?: boolean;
} ) {
	const id = `neco-calc-${ input.key }`;
	const common = {
		id,
		name: input.key,
		'data-wp-on--input': 'actions.change',
		'data-wp-context': JSON.stringify( { key: input.key } ),
	};
	return (
		<div className={ `neco-calc__field is-type-${ input.type }` }>
			<label htmlFor={ id }>{ input.label }</label>
			<span className="neco-calc__control">
				{ input.type === 'select' ? (
					<select
						{ ...common }
						{ ...( saving
							? {}
							: {
									defaultValue: String( input.default ),
									onChange: ( e: any ) =>
										onChange?.( Number( e.target.value ) ),
							  } ) }
					>
						{ ( input.options || [] ).map( ( o, i ) => (
							<option
								key={ i }
								value={ String( o.value ) }
								selected={
									saving
										? o.value === input.default
										: undefined
								}
							>
								{ o.label }
							</option>
						) ) }
					</select>
				) : (
					<input
						{ ...common }
						type={ input.type }
						inputMode="decimal"
						min={ input.min }
						max={ input.max }
						step={ input.step }
						{ ...( saving
							? { value: String( input.default ) }
							: {
									defaultValue: String(
										value ?? input.default
									),
									onChange: ( e: any ) =>
										onChange?.( Number( e.target.value ) ),
							  } ) }
					/>
				) }
				{ input.type === 'range' && (
					<output
						className="neco-calc__value"
						data-wp-context={ JSON.stringify( { key: input.key } ) }
						data-wp-text="state.inputValue"
					>
						{ formatNumber( value ?? input.default ) }
					</output>
				) }
				{ input.suffix && (
					<span className="neco-calc__suffix">{ input.suffix }</span>
				) }
			</span>
		</div>
	);
}

function Edit( { attributes: a, setAttributes }: any ) {
	const inputs: Input[] = useMemo( () => a.inputs || [], [ a.inputs ] );
	const outputs: Output[] = a.outputs || [];
	const [ values, setValues ] = useState< Record< string, number > >( {} );
	const vars = useMemo(
		() => ( { ...defaults( inputs ), ...values } ),
		[ inputs, values ]
	);
	const setInput = ( i: number, patch: Partial< Input > ) =>
		setAttributes( {
			inputs: inputs.map( ( x, j ) =>
				j === i ? { ...x, ...patch } : x
			),
		} );
	const setOutput = ( i: number, patch: Partial< Output > ) =>
		setAttributes( {
			outputs: outputs.map( ( x, j ) =>
				j === i ? { ...x, ...patch } : x
			),
		} );
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( '入力欄', 'wp-neco' ) }>
					{ inputs.map( ( input, i ) => (
						<div className="neco-calc__edit-item" key={ i }>
							<TextControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '見出し', 'wp-neco' ) }
								value={ input.label }
								onChange={ ( label: string ) =>
									setInput( i, { label } )
								}
							/>
							<TextControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __(
									'式で使う名前（半角英字）',
									'wp-neco'
								) }
								value={ input.key }
								onChange={ ( key: string ) =>
									setInput( i, {
										key: key.replace(
											/[^A-Za-z0-9_]/g,
											''
										),
									} )
								}
							/>
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '種類', 'wp-neco' ) }
								value={ input.type }
								options={ [
									{
										value: 'number',
										label: __( '数値の入力', 'wp-neco' ),
									},
									{
										value: 'range',
										label: __( 'スライダー', 'wp-neco' ),
									},
									{
										value: 'select',
										label: __( '選択肢', 'wp-neco' ),
									},
								] }
								onChange={ ( type: string ) =>
									setInput( i, {
										type: type as Input[ 'type' ],
									} )
								}
							/>
							{ input.type !== 'select' ? (
								<div className="neco-calc__edit-row">
									<TextControl
										__nextHasNoMarginBottom
										label={ __( '最小', 'wp-neco' ) }
										type="number"
										value={ String( input.min ?? '' ) }
										onChange={ ( v: string ) =>
											setInput( i, { min: Number( v ) } )
										}
									/>
									<TextControl
										__nextHasNoMarginBottom
										label={ __( '最大', 'wp-neco' ) }
										type="number"
										value={ String( input.max ?? '' ) }
										onChange={ ( v: string ) =>
											setInput( i, { max: Number( v ) } )
										}
									/>
									<TextControl
										__nextHasNoMarginBottom
										label={ __( '刻み', 'wp-neco' ) }
										type="number"
										value={ String( input.step ?? '' ) }
										onChange={ ( v: string ) =>
											setInput( i, { step: Number( v ) } )
										}
									/>
								</div>
							) : (
								<TextControl
									__nextHasNoMarginBottom
									__next40pxDefaultSize
									label={ __(
										'選択肢（「表示名=値」をカンマ区切り）',
										'wp-neco'
									) }
									value={ ( input.options || [] )
										.map(
											( o ) => `${ o.label }=${ o.value }`
										)
										.join( ', ' ) }
									onChange={ ( text: string ) =>
										setInput( i, {
											options: text
												.split( ',' )
												.map( ( part ) =>
													part.split( '=' )
												)
												.filter(
													( p ) => p[ 0 ]?.trim()
												)
												.map( ( p ) => ( {
													label: p[ 0 ].trim(),
													value:
														Number( p[ 1 ] ) || 0,
												} ) ),
										} )
									}
								/>
							) }
							<div className="neco-calc__edit-row">
								<TextControl
									__nextHasNoMarginBottom
									label={ __( '初期値', 'wp-neco' ) }
									type="number"
									value={ String( input.default ) }
									onChange={ ( v: string ) =>
										setInput( i, {
											default: Number( v ) || 0,
										} )
									}
								/>
								<TextControl
									__nextHasNoMarginBottom
									label={ __( '単位', 'wp-neco' ) }
									value={ input.suffix || '' }
									onChange={ ( suffix: string ) =>
										setInput( i, { suffix } )
									}
								/>
							</div>
							<Button
								variant="link"
								isDestructive
								onClick={ () =>
									setAttributes( {
										inputs: inputs.filter(
											( _, j ) => j !== i
										),
									} )
								}
							>
								{ __( 'この入力欄を削除', 'wp-neco' ) }
							</Button>
						</div>
					) ) }
					<Button
						variant="secondary"
						onClick={ () =>
							setAttributes( {
								inputs: [
									...inputs,
									{
										key: `x${ inputs.length + 1 }`,
										label: __( '新しい入力', 'wp-neco' ),
										type: 'number',
										default: 0,
										min: 0,
										max: 100,
										step: 1,
										suffix: '',
									},
								],
							} )
						}
					>
						{ __( '入力欄を追加', 'wp-neco' ) }
					</Button>
				</PanelBody>
				<PanelBody title={ __( '結果', 'wp-neco' ) }>
					<p className="components-base-control__help">
						{ sprintf(
							/* translators: %s: input names */
							__(
								'式では入力欄の名前（%s）、四則演算、^、比較、min・max・round・floor・ceil・abs・sqrt・pow・if が使えます。例：round(price * qty * 1.1)',
								'wp-neco'
							),
							inputs.map( ( x ) => x.key ).join( '、' )
						) }
					</p>
					{ outputs.map( ( output, i ) => {
						const problem = formulaProblem(
							output.formula,
							inputs
						);
						return (
							<div className="neco-calc__edit-item" key={ i }>
								<TextControl
									__nextHasNoMarginBottom
									__next40pxDefaultSize
									label={ __( '見出し', 'wp-neco' ) }
									value={ output.label }
									onChange={ ( label: string ) =>
										setOutput( i, { label } )
									}
								/>
								<TextControl
									__nextHasNoMarginBottom
									__next40pxDefaultSize
									label={ __( '式', 'wp-neco' ) }
									value={ output.formula }
									onChange={ ( formula: string ) =>
										setOutput( i, { formula } )
									}
								/>
								{ problem && (
									<Notice
										status="warning"
										isDismissible={ false }
									>
										{ problem }
									</Notice>
								) }
								<div className="neco-calc__edit-row">
									<TextControl
										__nextHasNoMarginBottom
										label={ __( '前に付ける', 'wp-neco' ) }
										value={ output.prefix }
										onChange={ ( prefix: string ) =>
											setOutput( i, { prefix } )
										}
									/>
									<TextControl
										__nextHasNoMarginBottom
										label={ __( '後に付ける', 'wp-neco' ) }
										value={ output.suffix }
										onChange={ ( suffix: string ) =>
											setOutput( i, { suffix } )
										}
									/>
									<TextControl
										__nextHasNoMarginBottom
										label={ __( '小数の桁', 'wp-neco' ) }
										type="number"
										value={ String( output.decimals ) }
										onChange={ ( v: string ) =>
											setOutput( i, {
												decimals: Math.max(
													0,
													Math.min(
														6,
														Number( v ) || 0
													)
												),
											} )
										}
									/>
								</div>
								<ToggleControl
									__nextHasNoMarginBottom
									label={ __( '大きく表示', 'wp-neco' ) }
									checked={ Boolean( output.emphasis ) }
									onChange={ ( emphasis: boolean ) =>
										setOutput( i, { emphasis } )
									}
								/>
								<Button
									variant="link"
									isDestructive
									onClick={ () =>
										setAttributes( {
											outputs: outputs.filter(
												( _, j ) => j !== i
											),
										} )
									}
								>
									{ __( 'この結果を削除', 'wp-neco' ) }
								</Button>
							</div>
						);
					} ) }
					<Button
						variant="secondary"
						onClick={ () =>
							setAttributes( {
								outputs: [
									...outputs,
									{
										label: __( '結果', 'wp-neco' ),
										formula: inputs[ 0 ]?.key || '0',
										decimals: 0,
										prefix: '',
										suffix: '',
									},
								],
							} )
						}
					>
						{ __( '結果を追加', 'wp-neco' ) }
					</Button>
				</PanelBody>
			</InspectorControls>
			<div { ...useBlockProps() }>
				<div className="neco-calc__inputs">
					{ inputs.map( ( input ) => (
						<Field
							key={ input.key }
							input={ input }
							value={ vars[ input.key ] }
							onChange={ ( v ) =>
								setValues( { ...values, [ input.key ]: v } )
							}
						/>
					) ) }
				</div>
				<dl className="neco-calc__outputs">
					{ outputs.map( ( output, i ) => {
						const value = evaluate( output.formula, vars );
						return (
							<div
								key={ i }
								className={
									output.emphasis ? 'is-emphasis' : ''
								}
							>
								<dt>{ output.label }</dt>
								<dd>
									{ value === null
										? '—'
										: `${ output.prefix }${ formatNumber(
												value,
												output.decimals
										  ) }${ output.suffix }` }
								</dd>
							</div>
						);
					} ) }
				</dl>
				<RichText
					tagName="p"
					className="neco-calc__note"
					value={ a.note }
					placeholder={ __(
						'注記（任意）：計算は目安です、など',
						'wp-neco'
					) }
					onChange={ ( note: string ) => setAttributes( { note } ) }
				/>
			</div>
		</>
	);
}

function Save( { attributes: a }: any ) {
	const inputs: Input[] = a.inputs || [];
	const outputs: Output[] = a.outputs || [];
	const vars = defaults( inputs );
	const blockProps = useBlockProps.save( {
		'data-wp-interactive': 'neco/calculator',
		'data-wp-context': JSON.stringify( { values: vars } ),
	} );
	return (
		<div { ...blockProps }>
			<form
				className="neco-calc__inputs"
				data-wp-on--submit="actions.submit"
			>
				{ inputs.map( ( input ) => (
					<Field key={ input.key } input={ input } saving />
				) ) }
			</form>
			<dl className="neco-calc__outputs" aria-live="polite">
				{ outputs.map( ( output, i ) => {
					const value = evaluate( output.formula, vars );
					return (
						<div
							key={ i }
							className={ output.emphasis ? 'is-emphasis' : '' }
						>
							<dt>{ output.label }</dt>
							<dd
								data-wp-context={ JSON.stringify( {
									formula: output.formula,
									decimals: output.decimals,
									prefix: output.prefix,
									suffix: output.suffix,
								} ) }
								data-wp-text="state.result"
							>
								{ value === null
									? '—'
									: `${ output.prefix }${ formatNumber(
											value,
											output.decimals
									  ) }${ output.suffix }` }
							</dd>
						</div>
					);
				} ) }
			</dl>
			{ a.note && (
				<RichText.Content
					tagName="p"
					className="neco-calc__note"
					value={ a.note }
				/>
			) }
		</div>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: Save } );
