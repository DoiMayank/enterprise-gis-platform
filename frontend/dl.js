import fs from 'fs';
import https from 'https';

const file = fs.createWriteStream("C:\\Users\\doima\\.gemini\\antigravity\\scratch\\sample.zip");
https.get("https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/zips/110m_cultural/ne_110m_admin_0_countries.zip", function(response) {
  if (response.statusCode === 301 || response.statusCode === 302) {
      https.get(response.headers.location, function(res2) {
          res2.pipe(file);
      });
  } else {
      response.pipe(file);
  }
});
