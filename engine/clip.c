#include <CoreFoundation/CoreFoundation.h>
#include <CoreGraphics/CoreGraphics.h>
#include <ImageIO/ImageIO.h>
#include <math.h>
#include "include/onnxruntime_c_api.h"
#define REQUIRE(expr) do { OrtStatus *err=expr;if(err){fprintf(stderr,"%s\n",v->GetErrorMessage(err));return 2;}}while(0)
#define W 224
#define N (W*W)
static int read_image(const char* file,float *out){
 CFURLRef url=CFURLCreateFromFileSystemRepresentation(NULL,(const UInt8*)file,strlen(file),0);
 CGImageSourceRef src=CGImageSourceCreateWithURL(url,NULL);CFRelease(url);if(!src)return 1;
 CGImageRef im=CGImageSourceCreateImageAtIndex(src,0,NULL);CFRelease(src);if(!im)return 1;
 const float mean[]={.48145466,.4578275,.40821073},std[]={.26862954,.26130258,.27577711};
 CGColorSpaceRef cs=CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
 unsigned char pix[N*4];
 CGContextRef ctx=CGBitmapContextCreate(pix,W,W,8,W*4,cs,kCGImageAlphaNoneSkipLast|kCGBitmapByteOrder32Big);
 CGColorSpaceRelease(cs);CGContextSetInterpolationQuality(ctx,kCGInterpolationHigh);
 for(int j=0;j<2;j++){
  float f=j?1.46f:1.f;
  CGRect dest=CGRectMake(W*(1.f-f)/2,W*(1.f-f)/2,W*f,W*f);
  CGContextDrawImage(ctx,dest,im);
  for(int k=0;k<3;k++)for(int i=0;i<N;i++)out[j*3*N+k*N+i]=(pix[4*i+k]/255.f-mean[k])/std[k];
 }
 CGContextRelease(ctx);CGImageRelease(im);return 0;
}
int main(int argc,char**argv){
 if(argc!=3)return 1;
 const OrtApi *v=OrtGetApiBase()->GetApi(ORT_API_VERSION);if(!v)return 2;
 OrtEnv* env;OrtSessionOptions* opt;OrtSession* sess;OrtMemoryInfo* mem;
 REQUIRE(v->CreateEnv(ORT_LOGGING_LEVEL_ERROR,"T05",&env));REQUIRE(v->CreateSessionOptions(&opt));
 REQUIRE(v->SetIntraOpNumThreads(opt,3));REQUIRE(v->SetInterOpNumThreads(opt,1));
 REQUIRE(v->CreateSession(env,"vision.onnx",opt,&sess));REQUIRE(v->CreateCpuMemoryInfo(OrtArenaAllocator,OrtMemTypeDefault,&mem));
 const char* in[]={"pixel_values"};const char* out[]={"image_embeds"};
 float *data=calloc(4*3*N,sizeof(float));if(read_image(argv[1],data)||read_image(argv[2],data+6*N))return 3;
 int64_t dims[]={4,3,W,W};OrtValue *input=NULL,*output=NULL;
 REQUIRE(v->CreateTensorWithDataAsOrtValue(mem,data,4*3*N*sizeof(float),dims,4,ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT,&input));
 REQUIRE(v->Run(sess,NULL,in,(const OrtValue *const *)&input,1,out,1,&output));
 float* ptr; REQUIRE(v->GetTensorMutableData(output,(void**)&ptr));fwrite(ptr,4,4*512,stdout);
 v->ReleaseValue(input);v->ReleaseValue(output);free(data);v->ReleaseMemoryInfo(mem);v->ReleaseSession(sess);v->ReleaseSessionOptions(opt);v->ReleaseEnv(env);return 0;
}
