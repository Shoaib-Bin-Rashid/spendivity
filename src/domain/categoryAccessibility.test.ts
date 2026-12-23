import {expect,it} from 'vitest';
import {CATEGORY_COLOR_CHOICES,CATEGORY_ICON_CHOICES,categoryColorLabel,categoryIconLabel} from './categories';

it('gives each category swatch and glyph a unique readable accessibility label',()=>{
 const colors=CATEGORY_COLOR_CHOICES.map(categoryColorLabel);
 const icons=CATEGORY_ICON_CHOICES.map(categoryIconLabel);
 expect(colors).toEqual(['Category color: Emerald','Category color: Blue','Category color: Violet','Category color: Amber','Category color: Red','Category color: Slate']);
 expect(new Set(icons).size).toBe(CATEGORY_ICON_CHOICES.length);
 expect(icons).toContain('Category icon: Fast food');
 expect(icons).toContain('Category icon: Pricetag');
 expect(icons.every(label=>!label.includes('-outline'))).toBe(true);
});
