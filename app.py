import urllib.request
import xml.etree.ElementTree as ET
import re
from urllib.parse import quote
from flask import Flask, render_template, jsonify

app = Flask(__name__)

def clean_html_for_tweet(category, html_body, date):
    # Remove HTML tags
    text = re.sub(r'<[^>]+>', '', html_body)
    # Replace multiple spaces/newlines with a single space
    text = re.sub(r'\s+', ' ', text).strip()
    
    prefix = f"BigQuery Update ({date}) - [{category}]\n"
    suffix = "\n#BigQuery #GoogleCloud"
    
    # Twitter link wrapper (23 chars reserved by Twitter for URLs)
    # Let's allocate ~200 characters for the content body
    max_body_len = 280 - len(prefix) - len(suffix) - 30
    if len(text) > max_body_len:
        text = text[:max_body_len - 3] + "..."
        
    return f"{prefix}{text}{suffix}"

def parse_content_html(html, date, entry_link):
    # Regex to find <h3>...</h3> and everything after it until next <h3> or end of string
    pattern = re.compile(r'<h3[^>]*>(.*?)</h3>(.*?)(?=<h3[^>]*>|$)', re.DOTALL | re.IGNORECASE)
    matches = pattern.findall(html)
    
    parsed_updates = []
    for index, match in enumerate(matches):
        category = match[0].strip()
        body = match[1].strip()
        
        tweet_text = clean_html_for_tweet(category, body, date)
        
        parsed_updates.append({
            'id': f"{date.replace(' ', '_').replace(',', '')}_{index}",
            'category': category,
            'body': body,
            'tweet_text': tweet_text
        })
    
    # Fallback if no <h3> found
    if not parsed_updates and html.strip():
        parsed_updates.append({
            'id': f"{date.replace(' ', '_').replace(',', '')}_0",
            'category': 'Update',
            'body': html,
            'tweet_text': clean_html_for_tweet('Update', html, date)
        })
        
    return parsed_updates

def fetch_release_notes():
    url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
    try:
        req = urllib.request.Request(
            url, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}
        )
        with urllib.request.urlopen(req, timeout=10) as response:
            xml_data = response.read()
            
        root = ET.fromstring(xml_data)
        namespace = {'atom': 'http://www.w3.org/2005/Atom'}
        
        entries = []
        for entry_node in root.findall('atom:entry', namespace):
            title_node = entry_node.find('atom:title', namespace)
            date = title_node.text if title_node is not None else ""
            
            link_node = entry_node.find('atom:link[@rel="alternate"]', namespace)
            if link_node is None:
                link_node = entry_node.find('atom:link', namespace)
            link = link_node.attrib.get('href', '') if link_node is not None else ""
            
            content_node = entry_node.find('atom:content', namespace)
            content_html = content_node.text if content_node is not None else ""
            
            updates = parse_content_html(content_html, date, link)
            
            entries.append({
                'date': date,
                'link': link,
                'updates': updates
            })
        return entries, None
    except Exception as e:
        return [], str(e)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/notes')
def get_notes():
    notes, error = fetch_release_notes()
    if error:
        return jsonify({'success': False, 'error': error}), 500
    return jsonify({'success': True, 'data': notes})

if __name__ == '__main__':
    app.run(debug=True, port=5000)
