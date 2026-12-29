export class NextResponse {
  static json(body: any, init?: ResponseInit) {
    return new Response(JSON.stringify(body), init);
  }
}
export class NextRequest extends Request {}
