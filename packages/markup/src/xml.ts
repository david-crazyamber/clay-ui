export interface XmlElement {
  tag: string;
  attrs: Record<string, string>;
  children: XmlElement[];
  text: string;
  line: number;
}

const NAME_START = /[A-Za-z_:]/;
const NAME_CHAR = /[A-Za-z0-9_.:-]/;

function decodeEntities(raw: string): string {
  if (!raw.includes('&')) return raw;
  return raw.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (match, body: string) => {
    switch (body) {
      case 'amp':
        return '&';
      case 'lt':
        return '<';
      case 'gt':
        return '>';
      case 'quot':
        return '"';
      case 'apos':
        return "'";
      default:
        if (body.startsWith('#x')) return String.fromCodePoint(parseInt(body.slice(2), 16));
        if (body.startsWith('#')) return String.fromCodePoint(parseInt(body.slice(1), 10));
        return match;
    }
  });
}

class XMLParser {
  private pos = 0;
  private line = 1;
  private column = 1;

  constructor(private readonly src: string) {}

  parse(): XmlElement {
    this.skipMisc();
    if (!this.startsWith('<')) this.error('expected root element');
    const root = this.parseElement();
    this.skipMisc();
    if (this.pos < this.src.length) this.error('unexpected trailing content');
    return root;
  }

  private error(message: string): never {
    throw new Error(`XML parse error at ${this.line}:${this.column}: ${message}`);
  }

  private startsWith(token: string): boolean {
    return this.src.startsWith(token, this.pos);
  }

  private peek(): string {
    return this.src[this.pos] ?? '';
  }

  private advance(): string {
    const ch = this.src[this.pos] ?? '';
    this.pos++;
    if (ch === '\n') {
      this.line++;
      this.column = 1;
    } else {
      this.column++;
    }
    return ch;
  }

  private consume(token: string): void {
    if (!this.startsWith(token)) this.error(`expected "${token}"`);
    for (let i = 0; i < token.length; i++) this.advance();
  }

  private skipWhitespace(): void {
    while (this.pos < this.src.length && /\s/.test(this.peek())) this.advance();
  }

  private skipComment(): void {
    this.consume('<!--');
    const end = this.src.indexOf('-->', this.pos);
    if (end < 0) this.error('unterminated comment');
    while (this.pos < end + 3) this.advance();
  }

  private skipInstruction(): void {
    this.consume('<?');
    const end = this.src.indexOf('?>', this.pos);
    if (end < 0) this.error('unterminated processing instruction');
    while (this.pos < end + 2) this.advance();
  }

  private skipDoctype(): void {
    this.consume('<!');
    let depth = 1;
    while (depth > 0 && this.pos < this.src.length) {
      const ch = this.advance();
      if (ch === '<') depth++;
      else if (ch === '>') depth--;
    }
    if (depth !== 0) this.error('unterminated declaration');
  }

  private skipMisc(): void {
    for (;;) {
      this.skipWhitespace();
      if (this.startsWith('<!--')) this.skipComment();
      else if (this.startsWith('<?')) this.skipInstruction();
      else if (this.startsWith('<!DOCTYPE') || this.startsWith('<!doctype')) this.skipDoctype();
      else break;
    }
  }

  private parseName(): string {
    if (!NAME_START.test(this.peek())) this.error('expected a name');
    let name = '';
    while (this.pos < this.src.length && NAME_CHAR.test(this.peek())) name += this.advance();
    return name;
  }

  private parseAttributes(): Record<string, string> {
    const attrs: Record<string, string> = {};
    for (;;) {
      this.skipWhitespace();
      if (this.startsWith('/>') || this.startsWith('>')) break;
      if (this.pos >= this.src.length) this.error('unterminated start tag');
      const name = this.parseName();
      this.skipWhitespace();
      this.consume('=');
      this.skipWhitespace();
      const quote = this.peek();
      if (quote !== '"' && quote !== "'") this.error(`attribute "${name}" must be quoted`);
      this.advance();
      let value = '';
      while (this.pos < this.src.length && this.peek() !== quote) value += this.advance();
      if (this.peek() !== quote) this.error(`unterminated attribute "${name}"`);
      this.advance();
      if (name in attrs) this.error(`duplicate attribute "${name}"`);
      attrs[name] = decodeEntities(value);
    }
    return attrs;
  }

  private parseElement(): XmlElement {
    const line = this.line;
    this.consume('<');
    const tag = this.parseName();
    const attrs = this.parseAttributes();
    const element: XmlElement = { tag, attrs, children: [], text: '', line };
    if (this.startsWith('/>')) {
      this.consume('/>');
      return element;
    }
    this.consume('>');
    for (;;) {
      if (this.pos >= this.src.length) this.error(`unclosed element <${tag}>`);
      if (this.startsWith('</')) {
        this.consume('</');
        const closeName = this.parseName();
        this.skipWhitespace();
        this.consume('>');
        if (closeName !== tag) this.error(`closing tag </${closeName}> does not match <${tag}>`);
        return element;
      }
      if (this.startsWith('<!--')) {
        this.skipComment();
        continue;
      }
      if (this.startsWith('<![CDATA[')) {
        this.consume('<![CDATA[');
        const end = this.src.indexOf(']]>', this.pos);
        if (end < 0) this.error('unterminated CDATA section');
        while (this.pos < end) element.text += this.advance();
        this.consume(']]>');
        continue;
      }
      if (this.startsWith('<?')) {
        this.skipInstruction();
        continue;
      }
      if (this.startsWith('<')) {
        element.children.push(this.parseElement());
        continue;
      }
      let text = '';
      while (this.pos < this.src.length && this.peek() !== '<') text += this.advance();
      element.text += decodeEntities(text);
    }
  }
}

export function parseXML(source: string): XmlElement {
  return new XMLParser(source).parse();
}
