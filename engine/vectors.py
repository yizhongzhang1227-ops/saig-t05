# Rebuild only. Supply the Xenova/clip-vit-base-patch32 tokenizer and quantized text encoder.
import tokenizers,numpy as np, onnxruntime as ort, json
from pathlib import Path
prompts={
 "stage":["a conference stage with a backdrop and audience seating","an event stage and large projection screen in a hall","a presentation stage in a conference venue","an auditorium with a stage viewed from the audience"],
 "hall":["an event venue with equipment and tables for a gathering","a conference room with people attending a meeting","a large indoor exhibition hall with booths","an indoor meeting room with rows of attendees"],
 "screen":["a large projection screen against the wall on a stage","a large LED display behind a stage","a large rectangular conference backdrop"],
 "chair":["rows of chairs facing a stage","audience chairs at a conference","rows of seats in an auditorium"],
 "sound":["a black loudspeaker on a tripod stand","a large audio speaker on stage","a public address loudspeaker"],
 "sign":["a check in desk at a conference","a reception counter at an event","a registration desk in a hall"],
 "guide":["a freestanding sign with an arrow for directions","a floor standing event sign","a vertical printed poster with lettering"],
 "tea":["a refreshment table with food and drinks","a catering station for a coffee break","a buffet table at a conference"],
 "console":["an audio mixing console and monitors for an event","a sound desk with a laptop in an event hall","an audio and video control booth"],
 "wall":["a printed photo wall with a logo for an event","a branded conference backdrop","a photo opportunity wall for guests"],
 "desk":["a close up of a laptop on a desk","a computer monitor or keyboard photographed close up","a closeup of a mobile phone","an office work desk with a computer"],
 "street":["an outdoor street with vehicles","a cityscape outdoors","trees and sky in a park outdoors"],
 "unrelated":["a close up of an animal","a close up of a sandwich on a plate","a bedroom with a bed","a close up of a person's face","a photo of a blank wall","a photo of a floor"],
 "plan":["an architectural floor plan or diagram","an isometric illustration of a room","a 3d rendering of an event hall from above"]
}
if __name__=='__main__':
 import sys
 root=Path(sys.argv[1])
 enc=tokenizers.Tokenizer.from_file(str(root/'tokenizer.json'))
 enc.enable_padding(pad_id=49407,pad_token='<|endoftext|>')
 sess=ort.InferenceSession(str(root/'text_model_quantized.onnx'))
 vals={}
 for k,group in prompts.items():
  a=np.array([i.ids for i in enc.encode_batch(['a photo of '+v for v in group])])
  b=sess.run(None,{'input_ids':a})[0];v=(b/np.linalg.norm(b,axis=1,keepdims=True)).mean(axis=0)
  vals[k]=(v/np.linalg.norm(v)).round(7).tolist()
 Path(__file__).with_name('text.json').write_text(json.dumps(vals))
