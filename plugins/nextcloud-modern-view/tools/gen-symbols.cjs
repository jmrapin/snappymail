// Usage (from the plugin folder): node tools/gen-symbols.cjs <@material-symbols/svg-400 package>/rounded css/symbols.css
const fs = require('fs'), path = require('path');
const [dir, out] = process.argv.slice(2);
const icons = ['reply','reply_all','forward','attach_email','attach_file','archive','report','delete',
	'drive_file_move','content_copy','label','mark_email_unread','mark_email_read','menu','close',
	'chevron_left','chevron_right','keyboard_arrow_down','keyboard_arrow_up','arrow_drop_down',
	'star','star-fill','verified_user','gpp_maybe','gpp_bad','download','print','open_in_new',
	'article','fullscreen','code','edit','unsubscribe','cloud_upload','visibility','event',
	'check_box','check_box_outline_blank','sort','filter_list','refresh',
	'flag','delete_forever','folder','search',
	'send','save','contacts','signature','lock','priority_high','minimize',
	'format_bold','format_italic','format_underlined','strikethrough_s','subscript','superscript',
	'format_list_numbered','format_list_bulleted','format_quote','format_indent_decrease','format_indent_increase',
	'format_align_left','format_align_center','format_align_right',
	'link','image','add_photo_alternate','undo','redo','format_clear','format_color_text','format_color_fill',
	'format_textdirection_l_to_r','format_textdirection_r_to_l',
	'settings','manage_accounts','palette','key','arrow_back','notifications','play_arrow','lock_open','check','add',
	'light_mode','dark_mode','text_decrease','text_increase',
	'flag-fill','report_off','edit_note','indeterminate_check_box',
	'inbox','draft','create_new_folder','settings','more_horiz','quickreply','schedule'];
let css = `/*
 * Material Symbols, Rounded, weight 400 (outline style; "-fill" = filled variant)
 * Copyright Google LLC, Apache License 2.0 - https://github.com/google/material-design-icons
 * SVGs from the npm package @material-symbols/svg-400 0.49.0 (rounded/), embedded as CSS masks
 * so no font or external request is needed. Regenerate: node tools/gen-symbols.cjs <@material-symbols/svg-400>/rounded css/symbols.css
 *
 * Usage: <i class="mi mi-reply"></i> - the icon takes the current text colour and is 1.25em.
 */
.mi {
	display: inline-block;
	flex: none;
	width: 1.25em;
	height: 1.25em;
	vertical-align: -.25em;
	background-color: currentColor;
	-webkit-mask: var(--mi) center / contain no-repeat;
	mask: var(--mi) center / contain no-repeat;
}
`;
for (const name of icons) {
	const svg = fs.readFileSync(path.join(dir, name + '.svg'), 'utf8').trim();
	if (!/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="48" height="48" viewBox="0 -960 960 960">(<path d="[^"<>]*"\/>)+<\/svg>$/.test(svg)) {
		throw new Error('unexpected SVG content: ' + name);
	}
	css += `.mi-${name.replace(/_/g, '-')} { --mi: url("data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}"); }\n`;
}
fs.writeFileSync(out, css.replace(/\r/g, ''));
console.log(`wrote ${icons.length} icons, ${css.length} bytes`);
