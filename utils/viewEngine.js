import ejs from 'ejs';

// What a view may tell the layout about its page
const PAGE_FIELDS = ['pageTitle', 'metaDescription', 'metaRobots'];

/**
 * EJS engine for Express that passes the page fields a view sets (`<% pageTitle = '…' %>`) on to the
 * layout. Express renders every template with its own copy of the locals, so an assignment in the view
 * would otherwise be lost before views/layout.ejs is rendered. Values given to res.render() win.
 *
 * @param {string} file
 * @param {object} options locals of this render; `_locals` is res.locals, which the layout shares
 * @param {(err: Error|null, html?: string) => void} callback
 */
export default function renderEjs(file, options, callback) {
  ejs.renderFile(file, options, (err, html) => {
    if (!err && options._locals) {
      for (const field of PAGE_FIELDS) {
        if (options[field] !== undefined) options._locals[field] = options[field];
      }
    }
    callback(err, html);
  });
}
