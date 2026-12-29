'use strict';
// Publish the existing page content with clean URLs and complete metadata.
// This deliberately does not invoke content/dashboard generators: their output
// belongs to the corresponding feature release, not a routing/branding release.
const path = require('node:path');
const root = path.resolve(__dirname, '..');
require('../content/plans-section.cjs').build(root);
require('./build-service-pages.cjs').build(root);
require('./build-sections.cjs').build(root);
require('./build-finance-terms.cjs').build(root);
require('./build-billionaires.cjs').build(root);
require('./build-news-seo.cjs').build(root);
require('./build-product-seo.cjs').build(root);
require('./build-catalog-presentation.cjs').build(root);
require('./build-product-social.cjs').build(root);
require('./build-site-metadata.cjs').build(root);
require('./build-calculator-guides.cjs').build(root);
require('./build-adsense-verification.cjs').build(root);
require('./build-clean-urls.cjs').build(root);
require('./build-discovery-links.cjs').build(root);
require('./build-content-relevance.cjs').build(root);
require('./build-release-assets.cjs').build(root);
require('./build-seo-inventory.cjs').build(root);
