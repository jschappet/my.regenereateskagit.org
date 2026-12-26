"""Generate a fresh US Letter batch. Requires ReportLab. Print each page once."""
from argparse import ArgumentParser
from pathlib import Path
from secrets import choice
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.graphics import renderPDF
from reportlab.lib.colors import HexColor
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.pagesizes import letter

alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
ink, green, line = '#193D36', '#21614F', '#95A9A1'


def sheet_id():
    # The last character catches a mistyped character in the manual fallback.
    digits = [choice(alphabet) for _ in range(9)]
    check = sum((2*i+1)*alphabet.index(d) for i, d in enumerate(digits))
    digits.append(alphabet[check % len(alphabet)])
    return ''.join(digits[:5]) + '-' + ''.join(digits[5:])


def page(c, code):
    def text(x,y,words,font='Helvetica',size=11,color=ink):
        c.setFillColor(HexColor(color))
        c.setFont(font,size)
        c.drawString(x,y,words)

    def rule(x,y,end,color=line,width=.6):
        c.setStrokeColor(HexColor(color))
        c.setLineWidth(width)
        c.line(x,y,end,y)

    text(42,744,'REGENERATE SKAGIT    /    STORMING THE SOUND','Helvetica-Bold',10,green)
    text(42,699,'My Skagit story','Times-Bold',37)
    text(43,675,'Choose one prompt. Write or sketch your story below.')
    url = 'https://my.regenerateskagit.org/spot/?sheet=' + code
    qr = QrCodeWidget(url,barWidth=100,barHeight=100,barLevel='Q',barBorder=4)
    d = Drawing(100,100)
    d.add(qr)
    renderPDF.draw(d,c,476,657)
    c.linkURL(url,(476,657,576,757),relative=0)
    text(483,649,code,'Courier-Bold',12)
    for i,(title,detail) in enumerate([
        ('A favorite spot', 'What makes this place special to you?'),
        ('A spot that needs attention', 'What did you notice? What could help?'),
        ('Storming the Sound', 'Who did you meet? What are you excited to try next?')
    ]):
        y = 622-i*28
        c.setStrokeColor(HexColor(green))
        c.setLineWidth(1)
        c.rect(43,y-1,11,11)
        text(64,y,title,'Helvetica-Bold',11)
        text(220,y,detail,'Helvetica',10.5)
    rule(42,546,570,green,1.1)
    text(42,515,'Story title','Helvetica-Bold')
    rule(106,513,570)
    text(42,481,'Place or nearby town','Helvetica-Bold')
    rule(166,479,570)
    text(42,446,'My story','Times-Bold',19)
    text(260,447,'Please leave out contact details and sensitive locations.','Helvetica',10)
    for i in range(12):
        rule(42,417-i*26,570)
    c.setFillColor(HexColor('#EFF4EF'))
    c.roundRect(40,34,532,76,8,fill=1,stroke=0)
    text(53,90,'Keep the paper and photo together','Helvetica-Bold',12)
    text(53,73,'Scan the code above, sign in and upload a photo of this page or a picture that goes with it.',size=10.5)
    text(53,57,'No phone? Give the sheet to the event team if you want their help uploading it.',size=10.5)
    text(53,42,'my.regenerateskagit.org/spot/    •    Paper story    •    '+code,'Helvetica-Bold',10,green)
    c.showPage()


if __name__ == '__main__':
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    parser.add_argument('--count',type=int,default=12)
    args=parser.parse_args()
    if args.count<1 or args.output.exists():
        parser.error('Choose a positive count and a new output filename.')
    args.output.parent.mkdir(parents=True,exist_ok=True)
    pdf=Canvas(str(args.output),pagesize=letter)
    pdf.setTitle('My Skagit story | Storming the Sound')
    pdf.setAuthor('Regenerate Skagit')
    issued=set()
    while len(issued)<args.count:
        code=sheet_id()
        if code not in issued:
            issued.add(code)
            page(pdf,code)
    pdf.save()
