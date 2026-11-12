/**
 * First use: the PLaMo Community License must be accepted before the model is downloaded
 * (design §7.5.1). Remembered per browser.
 */
import { __ } from '@wordpress/i18n';
import { useState } from '@wordpress/element';
import { Button, CheckboxControl, ExternalLink } from '@wordpress/components';

const KEY = 'neco-plamo-license';

export function licenseAccepted(): boolean {
	try {
		return window.localStorage.getItem( KEY ) === '1';
	} catch {
		return false;
	}
}

export function LicenseNotice( { onAccept }: { onAccept: () => void } ) {
	const [ checked, setChecked ] = useState( false );
	const config = ( window as any ).necoTranslate || {};
	return (
		<div className="neco-tr-license">
			<p>
				{ __(
					'翻訳には PFN の PLaMo 3 Translate を使います。初回はモデル（約548MB）を公式の配布元からこのブラウザーに取得し、保存します。翻訳はこのブラウザーの中で行い、文章を外部に送りません。',
					'wp-neco'
				) }
			</p>
			<p>
				<ExternalLink href={ config.licenseUrl }>
					{ __( 'PLaMo Community License の利用条件', 'wp-neco' ) }
				</ExternalLink>
			</p>
			<CheckboxControl
				__nextHasNoMarginBottom
				label={ __( '利用条件を確認し、同意します', 'wp-neco' ) }
				checked={ checked }
				onChange={ setChecked }
			/>
			<Button
				variant="primary"
				disabled={ ! checked }
				onClick={ () => {
					try {
						window.localStorage.setItem( KEY, '1' );
					} catch {
						// Session only.
					}
					onAccept();
				} }
			>
				{ __( '同意して続ける', 'wp-neco' ) }
			</Button>
		</div>
	);
}
