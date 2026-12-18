// Point Check • runs on the Mac hosting the project. No network access.
import Foundation
import Vision
import CoreGraphics
import ImageIO
enum Issue: Error { case image, model }
struct Sample {
    var image: CGImage
    var hues = [Double](repeating: 0, count: 12)
    var contrast = 0.0, brightness = 0.0, sat = 0.0
    init(_ path: String) throws {
        guard let src = CGImageSourceCreateWithURL(URL(fileURLWithPath:path) as CFURL,nil),
          let im = CGImageSourceCreateThumbnailAtIndex(src, 0, [
            kCGImageSourceCreateThumbnailFromImageAlways:true,
            kCGImageSourceCreateThumbnailWithTransform:true,
            kCGImageSourceThumbnailMaxPixelSize:1152] as CFDictionary) else { throw Issue.image }
        image = im
        let n = 112
        var data = [UInt8](repeating:0,count:4*n*n)
        data.withUnsafeMutableBytes { p in
            let ctx = CGContext(data:p.baseAddress,width:n,height:n,bitsPerComponent:8,bytesPerRow:n*4,
              space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)!
            ctx.draw(im,in:CGRect(x:0,y:0,width:n,height:n))
        }
        var sq = 0.0
        for i in stride(from:0,to:data.count,by:4) {
            let r=Double(data[i]),g=Double(data[i+1]),b=Double(data[i+2])
            let l=(0.299*r+0.587*g+0.114*b)/255
            let m=max(r,g,b), d=m-min(r,g,b)
            brightness += l
            sq += l*l
            if d<42 || m<75 || d/m<0.34 {continue}
            var hue:Double = 0
            if m==r { hue=(g-b)/d }
            else if m==g { hue=2+(b-r)/d }
            else { hue=4+(r-g)/d }
            let k = Int((hue*2+12).rounded())%12
            let w = d/255
            hues[k] += w; sat += w
        }
        brightness /= Double(n*n)
        contrast = sqrt(max(0,sq/Double(n*n)-brightness*brightness))
        let total=max(1,sat)
        hues=hues.map{$0/total}
        sat /= Double(n*n)
    }
    func feature() throws -> VNFeaturePrintObservation {
        let r = VNGenerateImageFeaturePrintRequest()
        r.revision=VNGenerateImageFeaturePrintRequestRevision2
        r.imageCropAndScaleOption = .scaleFit
        try VNImageRequestHandler(cgImage:image,options:[:]).perform([r])
        guard let f=r.results?.first as? VNFeaturePrintObservation else {throw Issue.model}
        return f
    }
    var summary:[String:Any] { ["hues":hues,"contrast":contrast,"brightness":brightness,"sat":sat] }
}
do {
 let photo=try Sample(CommandLine.arguments[1])
 var info:[String:Any] = ["photo":photo.summary]
 if CommandLine.arguments.count>2 {
    let ref=try Sample(CommandLine.arguments[2])
    info["ref"]=ref.summary
    do {
        var d:Float = 0
        let f=try ref.feature()
        try f.computeDistance(&d,to:photo.feature())
        info["distance"]=d
    } catch {info["fallback"]=true}
 }
 print(String(data:try JSONSerialization.data(withJSONObject:info),encoding:.utf8)!)
} catch {exit(2)}
