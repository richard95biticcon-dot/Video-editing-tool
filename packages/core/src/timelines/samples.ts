/** Small timelines for the tests, written the way the other programs write them. */

const rate = (timebase: number, ntsc: boolean): string => `<rate>
	<timebase>${timebase}</timebase>
	<ntsc>${ntsc ? 'TRUE' : 'FALSE'}</ntsc>
</rate>`;

const premiereSound = (id: string, clip: { name: string; file: string; start: number | -1; end: number | -1; in: number; out: number; channel: number; type?: 'stereo' | 'mono'; level?: string; pan?: number; links?: string[] }): string => `<clipitem id="${id}" premiereChannelType="${clip.type ?? 'stereo'}">
	<masterclipid>masterclip-1</masterclipid>
	<name>${clip.name}</name>
	<enabled>TRUE</enabled>
	<duration>2400</duration>
	${rate(24, true)}
	<start>${clip.start}</start>
	<end>${clip.end}</end>
	<in>${clip.in}</in>
	<out>${clip.out}</out>
	<pproTicksIn>${clip.in * 10594584000}</pproTicksIn>
	<pproTicksOut>${clip.out * 10594584000}</pproTicksOut>
	${clip.file}
	<sourcetrack>
		<mediatype>audio</mediatype>
		<trackindex>${clip.channel}</trackindex>
	</sourcetrack>
	${clip.level ?? ''}
	${clip.pan === undefined ? '' : `<filter><effect><name>Audio Pan</name><effectid>audiopan</effectid><effectcategory>audiopan</effectcategory><effecttype>audiopan</effecttype><mediatype>audio</mediatype><parameter authoringApp="PremierePro"><parameterid>pan</parameterid><name>Pan</name><valuemin>-1</valuemin><valuemax>1</valuemax><value>${clip.pan}</value></parameter></effect></filter>`}
	${(clip.links ?? []).map((link) => `<link><linkclipref>${link}</linkclipref><mediatype>${link.includes('v') ? 'video' : 'audio'}</mediatype><trackindex>1</trackindex><clipindex>1</clipindex></link>`).join('\n')}
	<labels><label2>Iris</label2></labels>
</clipitem>`;

const level = (gain: number): string => `<filter><effect><name>Audio Levels</name><effectid>audiolevels</effectid><effectcategory>audiolevels</effectcategory><effecttype>audiolevels</effecttype><mediatype>audio</mediatype><pproBypass>false</pproBypass><parameter authoringApp="PremierePro"><parameterid>level</parameterid><name>Level</name><valuemin>0</valuemin><valuemax>3.98109</valuemax><value>${gain}</value></parameter></effect></filter>`;

const interview = `<file id="file-1">
	<name>Interview one.mov</name>
	<pathurl>file://localhost/Volumes/Work%20Disk/Footage/Interview%20one.mov</pathurl>
	${rate(24, true)}
	<duration>2400</duration>
	<timecode>${rate(24, true)}<string>01:00:00:00</string><frame>86400</frame><displayformat>NDF</displayformat></timecode>
	<media>
		<video><samplecharacteristics>${rate(24, true)}<width>3840</width><height>2160</height><anamorphic>FALSE</anamorphic><pixelaspectratio>square</pixelaspectratio><fielddominance>none</fielddominance></samplecharacteristics></video>
		<audio><samplecharacteristics><depth>16</depth><samplerate>48000</samplerate></samplecharacteristics><channelcount>2</channelcount></audio>
	</media>
</file>`;

/**
 * As Premiere Pro exports it: 23.976 pictures a second, footage in 4K at half its size, a dissolve whose clips say -1, stereo sounds as two tracks, a photo
 * that grows, a title of its own kind, music at half its level that fades out, markers and an in and an out point.
 */
export const PREMIERE = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE xmeml>
<xmeml version="4">
	<sequence id="sequence-1" TL.SQAudioVisibleBase="0" MZ.Sequence.VideoTimeDisplayFormat="110" explodedTracks="true">
		<uuid>5b1ad15e-0001-4d0f-9f3f-000000000001</uuid>
		<duration>240</duration>
		${rate(24, true)}
		<name>Launch &amp; learn 16x9</name>
		<in>24</in>
		<out>216</out>
		<media>
			<video>
				<format>
					<samplecharacteristics>
						${rate(24, true)}
						<codec><name>Apple ProRes 422</name></codec>
						<width>1920</width>
						<height>1080</height>
						<anamorphic>FALSE</anamorphic>
						<pixelaspectratio>square</pixelaspectratio>
						<fielddominance>none</fielddominance>
						<colordepth>24</colordepth>
					</samplecharacteristics>
				</format>
				<track TL.SQTrackShy="0" TL.SQTrackExpandedHeight="41" TL.SQTrackExpanded="0" MZ.TrackTargeted="1">
					<clipitem id="clipitem-v1">
						<masterclipid>masterclip-1</masterclipid>
						<name>Interview one.mov</name>
						<enabled>TRUE</enabled>
						<duration>2400</duration>
						${rate(24, true)}
						<start>0</start>
						<end>-1</end>
						<in>240</in>
						<out>350</out>
						<pproTicksIn>2542700160000</pproTicksIn>
						<pproTicksOut>3708104400000</pproTicksOut>
						<alphatype>none</alphatype>
						<pixelaspectratio>square</pixelaspectratio>
						<anamorphic>FALSE</anamorphic>
						${interview}
						<filter><effect><name>Basic Motion</name><effectid>basic</effectid><effectcategory>motion</effectcategory><effecttype>motion</effecttype><mediatype>video</mediatype><pproBypass>false</pproBypass>
							<parameter authoringApp="PremierePro"><parameterid>scale</parameterid><name>Scale</name><valuemin>0</valuemin><valuemax>1000</valuemax><value>50</value></parameter>
							<parameter authoringApp="PremierePro"><parameterid>rotation</parameterid><name>Rotation</name><valuemin>-8640</valuemin><valuemax>8640</valuemax><value>0</value></parameter>
							<parameter authoringApp="PremierePro"><parameterid>center</parameterid><name>Center</name><value><horiz>0</horiz><vert>0</vert></value></parameter>
							<parameter authoringApp="PremierePro"><parameterid>centerOffset</parameterid><name>Anchor Point</name><value><horiz>0</horiz><vert>0</vert></value></parameter>
							<parameter authoringApp="PremierePro"><parameterid>antiflicker</parameterid><name>Anti-flicker Filter</name><valuemin>0.0</valuemin><valuemax>1.0</valuemax><value>0</value></parameter>
						</effect></filter>
						<filter><effect><name>Lumetri Color</name><effectid>Lumetri</effectid><effectcategory>Color Correction</effectcategory><effecttype>filter</effecttype><mediatype>video</mediatype><pproBypass>false</pproBypass></effect></filter>
						<marker><comment>Best answer</comment><name>Quote</name><in>300</in><out>-1</out></marker>
						<link><linkclipref>clipitem-v1</linkclipref><mediatype>video</mediatype><trackindex>1</trackindex><clipindex>1</clipindex></link>
						<link><linkclipref>clipitem-a1</linkclipref><mediatype>audio</mediatype><trackindex>1</trackindex><clipindex>1</clipindex><groupindex>1</groupindex></link>
						<link><linkclipref>clipitem-a2</linkclipref><mediatype>audio</mediatype><trackindex>2</trackindex><clipindex>1</clipindex><groupindex>1</groupindex></link>
						<logginginfo><description></description><scene></scene><shottake></shottake><lognote></lognote><good></good></logginginfo>
						<labels><label2>Iris</label2></labels>
					</clipitem>
					<transitionitem>
						<start>90</start>
						<end>110</end>
						<alignment>center</alignment>
						<cutPointTicks>105945840000</cutPointTicks>
						${rate(24, true)}
						<effect><name>Cross Dissolve</name><effectid>Cross Dissolve</effectid><effectcategory>Dissolve</effectcategory><effecttype>transition</effecttype><mediatype>video</mediatype><wipecode>0</wipecode><wipeaccuracy>100</wipeaccuracy><startratio>0</startratio><endratio>1</endratio><reverse>FALSE</reverse></effect>
					</transitionitem>
					<clipitem id="clipitem-v2">
						<masterclipid>masterclip-1</masterclipid>
						<name>Interview one.mov</name>
						<enabled>TRUE</enabled>
						<duration>2400</duration>
						${rate(24, true)}
						<start>-1</start>
						<end>240</end>
						<in>990</in>
						<out>1140</out>
						<file id="file-1"/>
						<link><linkclipref>clipitem-v2</linkclipref><mediatype>video</mediatype><trackindex>1</trackindex><clipindex>2</clipindex></link>
						<link><linkclipref>clipitem-a3</linkclipref><mediatype>audio</mediatype><trackindex>1</trackindex><clipindex>2</clipindex><groupindex>1</groupindex></link>
						<link><linkclipref>clipitem-a4</linkclipref><mediatype>audio</mediatype><trackindex>2</trackindex><clipindex>2</clipindex><groupindex>1</groupindex></link>
					</clipitem>
					<enabled>TRUE</enabled>
					<locked>FALSE</locked>
				</track>
				<track TL.SQTrackShy="0" TL.SQTrackExpandedHeight="41">
					<clipitem id="clipitem-p1">
						<name>Product.png</name>
						<enabled>TRUE</enabled>
						<duration>1294705</duration>
						${rate(24, true)}
						<start>48</start>
						<end>96</end>
						<in>107892</in>
						<out>107940</out>
						<stillframe>TRUE</stillframe>
						<alphatype>straight</alphatype>
						<file id="file-2"><name>Product.png</name><pathurl>file://localhost/Volumes/Work%20Disk/Stills/Product.png</pathurl>${rate(30, true)}<timecode>${rate(30, true)}<string>00;00;00;00</string><frame>0</frame><displayformat>DF</displayformat></timecode><media><video><samplecharacteristics>${rate(30, true)}<width>1000</width><height>1000</height></samplecharacteristics></video></media></file>
						<filter><effect><name>Basic Motion</name><effectid>basic</effectid><effectcategory>motion</effectcategory><effecttype>motion</effecttype><mediatype>video</mediatype>
							<parameter authoringApp="PremierePro"><parameterid>scale</parameterid><name>Scale</name><valuemin>0</valuemin><valuemax>1000</valuemax><value>54</value>
								<keyframe><when>107892</when><value>54</value></keyframe>
								<keyframe><when>107916</when><value>108</value><interpolation><name>FCPCurve</name></interpolation></keyframe>
							</parameter>
							<parameter authoringApp="PremierePro"><parameterid>rotation</parameterid><name>Rotation</name><valuemin>-8640</valuemin><valuemax>8640</valuemax><value>15</value></parameter>
							<parameter authoringApp="PremierePro"><parameterid>center</parameterid><name>Center</name><value><horiz>0.48</horiz><vert>-0.27</vert></value></parameter>
							<parameter authoringApp="PremierePro"><parameterid>centerOffset</parameterid><name>Anchor Point</name><value><horiz>0</horiz><vert>0</vert></value></parameter>
						</effect></filter>
						<filter><effect><name>Opacity</name><effectid>opacity</effectid><effectcategory>motion</effectcategory><effecttype>motion</effecttype><mediatype>video</mediatype><parameter authoringApp="PremierePro"><parameterid>opacity</parameterid><name>opacity</name><valuemin>0</valuemin><valuemax>100</valuemax><value>80</value></parameter></effect></filter>
					</clipitem>
					<clipitem id="clipitem-t1">
						<name>Graphic</name>
						<enabled>TRUE</enabled>
						<duration>1294705</duration>
						${rate(24, true)}
						<start>120</start>
						<end>192</end>
						<in>107892</in>
						<out>107964</out>
						<file id="file-3"><name>Graphic</name><mediaSource>GraphicAndType</mediaSource>${rate(24, true)}<media><video><samplecharacteristics>${rate(24, true)}<width>1920</width><height>1080</height></samplecharacteristics></video></media></file>
						<filter><effect><name>Learn it in a day</name><effectid>GraphicAndType</effectid><effectcategory>graphic</effectcategory><effecttype>filter</effecttype><mediatype>video</mediatype><parameter authoringApp="PremierePro"><parameterid>1</parameterid><name>Source Text</name><hash>1c1c7ab2-0000-0000-0000-000000000000</hash><value>FAIAAAAAAAB7ACIAbQBUAGUAeAB0AFAAYQByAGEAbQAiADoAewB9AH0A</value></parameter></effect></filter>
					</clipitem>
					<enabled>TRUE</enabled>
					<locked>FALSE</locked>
				</track>
			</video>
			<audio>
				<numOutputChannels>2</numOutputChannels>
				<format><samplecharacteristics><depth>16</depth><samplerate>48000</samplerate></samplecharacteristics></format>
				<track TL.SQTrackAudioKeyframeStyle="0" PannerCurrentValue="0.5" PannerName="Balance" currentExplodedTrackIndex="0" totalExplodedTrackCount="2" premiereTrackType="Stereo">
					${premiereSound('clipitem-a1', { name: 'Interview one.mov', file: '<file id="file-1"/>', start: 0, end: 100, in: 240, out: 340, channel: 1, level: level(0.501187), links: ['clipitem-v1', 'clipitem-a1', 'clipitem-a2'] })}
					${premiereSound('clipitem-a3', { name: 'Interview one.mov', file: '<file id="file-1"/>', start: 100, end: 240, in: 1000, out: 1140, channel: 1, links: ['clipitem-v2', 'clipitem-a3', 'clipitem-a4'] })}
					<enabled>TRUE</enabled>
					<locked>FALSE</locked>
					<outputchannelindex>1</outputchannelindex>
				</track>
				<track TL.SQTrackAudioKeyframeStyle="0" PannerCurrentValue="0.5" PannerName="Balance" currentExplodedTrackIndex="1" totalExplodedTrackCount="2" premiereTrackType="Stereo">
					${premiereSound('clipitem-a2', { name: 'Interview one.mov', file: '<file id="file-1"/>', start: 0, end: 100, in: 240, out: 340, channel: 2, level: level(0.501187), links: ['clipitem-v1', 'clipitem-a1', 'clipitem-a2'] })}
					${premiereSound('clipitem-a4', { name: 'Interview one.mov', file: '<file id="file-1"/>', start: 100, end: 240, in: 1000, out: 1140, channel: 2, links: ['clipitem-v2', 'clipitem-a3', 'clipitem-a4'] })}
					<enabled>TRUE</enabled>
					<locked>FALSE</locked>
					<outputchannelindex>2</outputchannelindex>
				</track>
				<track currentExplodedTrackIndex="0" totalExplodedTrackCount="2" premiereTrackType="Stereo">
					${premiereSound('clipitem-m1', { name: 'Music bed.wav', file: `<file id="file-4"><name>Music bed.wav</name><pathurl>file://localhost/Volumes/Work%20Disk/Sound/Music%20bed.wav</pathurl>${rate(30, true)}<duration>5394</duration><media><audio><samplecharacteristics><depth>16</depth><samplerate>48000</samplerate></samplecharacteristics><channelcount>2</channelcount></audio></media></file>`, start: 0, end: -1, in: 48, out: 288, channel: 1, level: level(0.251189) })}
					<transitionitem><start>216</start><end>240</end><alignment>end-black</alignment><cutPointTicks>0</cutPointTicks>${rate(24, true)}<effect><name>Cross Fade ( 0dB)</name><effectid>KGAudioTransCrossFade0dB</effectid><effecttype>transition</effecttype><mediatype>audio</mediatype></effect></transitionitem>
					<enabled>FALSE</enabled>
					<locked>FALSE</locked>
				</track>
				<track currentExplodedTrackIndex="1" totalExplodedTrackCount="2" premiereTrackType="Stereo">
					${premiereSound('clipitem-m2', { name: 'Music bed.wav', file: '<file id="file-4"/>', start: 0, end: -1, in: 48, out: 288, channel: 2, level: level(0.251189) })}
					<transitionitem><start>216</start><end>240</end><alignment>end-black</alignment><cutPointTicks>0</cutPointTicks>${rate(24, true)}<effect><name>Cross Fade ( 0dB)</name><effectid>KGAudioTransCrossFade0dB</effectid><effecttype>transition</effecttype><mediatype>audio</mediatype></effect></transitionitem>
					<enabled>FALSE</enabled>
					<locked>FALSE</locked>
				</track>
			</audio>
		</media>
		<timecode>${rate(24, true)}<string>00:00:00:00</string><frame>0</frame><displayformat>NDF</displayformat></timecode>
		<marker><comment></comment><name>Offer starts</name><in>120</in><out>144</out><pproColor>4294741314</pproColor></marker>
		<labels><label2>Forest</label2></labels>
	</sequence>
</xmeml>
`;

/**
 * As DaVinci Resolve exports it: 29.97 drop frame that begins at one o'clock, ids with spaces, links without a kind, a clip at double speed, one that runs
 * backwards, a nested timeline with its sound, a crop, a blend mode and a plain text generator.
 */
export const RESOLVE = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE xmeml>
<xmeml version="5">
    <sequence>
        <name>Timeline 1 (Resolve)</name>
        <duration>600</duration>
        ${rate(30, true)}
        <in>-1</in>
        <out>-1</out>
        <timecode><string>01:00:00;00</string><frame>107892</frame><displayformat>DF</displayformat>${rate(30, true)}</timecode>
        <media>
            <video>
                <track>
                    <clipitem id="A001_C001.mov 0">
                        <name>A001_C001.mov</name>
                        <duration>1500</duration>
                        ${rate(30, true)}
                        <start>0</start>
                        <end>150</end>
                        <enabled>TRUE</enabled>
                        <in>100</in>
                        <out>250</out>
                        <file id="A001_C001.mov 2">
                            <duration>3000</duration>
                            ${rate(30, true)}
                            <name>A001_C001.mov</name>
                            <pathurl>file:///D%3a/Dreh%20M%c3%bcnchen/A001_C001.mov</pathurl>
                            <timecode><string>10:00:00;00</string><displayformat>DF</displayformat>${rate(30, true)}</timecode>
                            <media><video><duration>3000</duration><samplecharacteristics><width>1920</width><height>1080</height></samplecharacteristics></video><audio><channelcount>2</channelcount></audio></media>
                        </file>
                        <compositemode>normal</compositemode>
                        <filter><enabled>TRUE</enabled><start>0</start><end>1500</end><effect><name>Time Remap</name><effectid>timeremap</effectid><effecttype>motion</effecttype><mediatype>video</mediatype><effectcategory>motion</effectcategory>
                            <parameter><name>speed</name><parameterid>speed</parameterid><value>200</value><valuemin>-10000</valuemin><valuemax>10000</valuemax></parameter>
                            <parameter><name>reverse</name><parameterid>reverse</parameterid><value>FALSE</value></parameter>
                            <parameter><name>frameblending</name><parameterid>frameblending</parameterid><value>FALSE</value></parameter>
                            <parameter><name>variablespeed</name><parameterid>variablespeed</parameterid><value>0</value><valuemin>0</valuemin><valuemax>1</valuemax></parameter>
                        </effect></filter>
                        <filter><enabled>TRUE</enabled><start>0</start><end>1500</end><effect><name>Crop</name><effectid>crop</effectid><effecttype>motion</effecttype><mediatype>video</mediatype><effectcategory>motion</effectcategory>
                            <parameter><name>left</name><parameterid>left</parameterid><value>10</value><valuemin>0</valuemin><valuemax>100</valuemax></parameter>
                            <parameter><name>right</name><parameterid>right</parameterid><value>25</value><valuemin>0</valuemin><valuemax>100</valuemax></parameter>
                            <parameter><name>top</name><parameterid>top</parameterid><value>0</value><valuemin>0</valuemin><valuemax>100</valuemax></parameter>
                            <parameter><name>bottom</name><parameterid>bottom</parameterid><value>0</value><valuemin>0</valuemin><valuemax>100</valuemax></parameter>
                        </effect></filter>
                        <link><linkclipref>A001_C001.mov 0</linkclipref></link>
                        <link><linkclipref>A001_C001.mov 7</linkclipref></link>
                    </clipitem>
                    <clipitem id="A001_C001.mov 3">
                        <name>A001_C001.mov</name>
                        <duration>3000</duration>
                        ${rate(30, true)}
                        <start>150</start>
                        <end>300</end>
                        <enabled>TRUE</enabled>
                        <in>500</in>
                        <out>650</out>
                        <file id="A001_C001.mov 2"/>
                        <compositemode>screen</compositemode>
                        <filter><enabled>TRUE</enabled><effect><name>Time Remap</name><effectid>timeremap</effectid><effecttype>motion</effecttype><mediatype>video</mediatype>
                            <parameter><name>speed</name><parameterid>speed</parameterid><value>100</value></parameter>
                            <parameter><name>reverse</name><parameterid>reverse</parameterid><value>TRUE</value></parameter>
                        </effect></filter>
                    </clipitem>
                    <clipitem id="Opener 4">
                        <name>Opener</name>
                        <duration>90</duration>
                        ${rate(30, true)}
                        <start>330</start>
                        <end>390</end>
                        <enabled>TRUE</enabled>
                        <in>15</in>
                        <out>75</out>
                        <sequence id="Opener">
                            <name>Opener</name>
                            <duration>90</duration>
                            ${rate(30, true)}
                            <media><video><format><samplecharacteristics><width>1920</width><height>1080</height></samplecharacteristics></format><track><clipitem id="Logo 5"><name>Logo.png</name><duration>90</duration>${rate(30, true)}<start>0</start><end>90</end><in>0</in><out>90</out><file id="Logo 6"><name>Logo.png</name><pathurl>file:///D%3a/Logo.png</pathurl><media><video><samplecharacteristics><width>800</width><height>400</height></samplecharacteristics></video></media></file></clipitem></track></video></media>
                        </sequence>
                        <link><linkclipref>Opener 8</linkclipref></link>
                    </clipitem>
                    <enabled>TRUE</enabled>
                    <locked>FALSE</locked>
                </track>
                <track>
                    <generatoritem id="Text 9">
                        <name>Text</name>
                        <duration>120</duration>
                        ${rate(30, true)}
                        <start>30</start>
                        <end>120</end>
                        <enabled>TRUE</enabled>
                        <in>0</in>
                        <out>90</out>
                        <effect><name>Text</name><effectid>Text</effectid><effectcategory>Text</effectcategory><effecttype>generator</effecttype><mediatype>video</mediatype>
                            <parameter><parameterid>str</parameterid><name>Text</name><value>Zwei Tage&#13;im Schnee</value></parameter>
                            <parameter><parameterid>fontname</parameterid><name>Font</name><value>Helvetica Neue</value></parameter>
                            <parameter><parameterid>fontsize</parameterid><name>Size</name><value>72</value></parameter>
                            <parameter><parameterid>fontstyle</parameterid><name>Style</name><value>2</value></parameter>
                            <parameter><parameterid>fontalign</parameterid><name>Alignment</name><value>1</value></parameter>
                            <parameter><parameterid>fontcolor</parameterid><name>Font Color</name><value><alpha>255</alpha><red>255</red><green>204</green><blue>0</blue></value></parameter>
                            <parameter><parameterid>origin</parameterid><name>Origin</name><value><horiz>-0.2</horiz><vert>0.3</vert></value></parameter>
                        </effect>
                    </generatoritem>
                    <generatoritem id="Bars 10"><name>SMPTE Bars</name><duration>30</duration>${rate(30, true)}<start>400</start><end>430</end><in>0</in><out>30</out><effect><name>SMPTE Bars</name><effectid>Bars</effectid><effecttype>generator</effecttype><mediatype>video</mediatype></effect></generatoritem>
                    <enabled>TRUE</enabled>
                    <locked>TRUE</locked>
                </track>
                <format><samplecharacteristics><width>1920</width><height>1080</height><pixelaspectratio>square</pixelaspectratio>${rate(30, true)}</samplecharacteristics></format>
            </video>
            <audio>
                <track>
                    <clipitem id="A001_C001.mov 7">
                        <name>A001_C001.mov</name>
                        <duration>1500</duration>
                        ${rate(30, true)}
                        <start>0</start>
                        <end>150</end>
                        <enabled>TRUE</enabled>
                        <in>100</in>
                        <out>250</out>
                        <file id="A001_C001.mov 2"/>
                        <sourcetrack><mediatype>audio</mediatype><trackindex>1</trackindex></sourcetrack>
                        <filter><enabled>TRUE</enabled><effect><name>Audio Pan</name><effectid>audiopan</effectid><effecttype>audiopan</effecttype><mediatype>audio</mediatype><parameter><name>Pan</name><parameterid>pan</parameterid><value>0</value><valuemin>-1</valuemin><valuemax>1</valuemax></parameter></effect></filter>
                        <filter><enabled>TRUE</enabled><effect><name>Time Remap</name><effectid>timeremap</effectid><effecttype>motion</effecttype><mediatype>audio</mediatype><parameter><name>speed</name><parameterid>speed</parameterid><value>200</value></parameter></effect></filter>
                        <link><linkclipref>A001_C001.mov 0</linkclipref></link>
                        <link><linkclipref>A001_C001.mov 7</linkclipref></link>
                    </clipitem>
                    <clipitem id="Opener 8">
                        <name>Opener</name>
                        <duration>90</duration>
                        ${rate(30, true)}
                        <start>330</start>
                        <end>390</end>
                        <in>15</in>
                        <out>75</out>
                        <sequence id="Opener"/>
                        <sourcetrack><mediatype>audio</mediatype><trackindex>1</trackindex></sourcetrack>
                        <filter><effect><name>Audio Levels</name><effectid>audiolevels</effectid><effecttype>audiolevels</effecttype><mediatype>audio</mediatype><parameter><name>Level</name><parameterid>level</parameterid><value>0.5</value></parameter></effect></filter>
                        <link><linkclipref>Opener 4</linkclipref></link>
                    </clipitem>
                    <enabled>TRUE</enabled>
                    <locked>FALSE</locked>
                </track>
            </audio>
        </media>
    </sequence>
</xmeml>
`;

/**
 * As Final Cut Pro exports it: 29.97 pictures a second, footage whose clock begins at one o'clock, a photo connected above, a title with two styles, a
 * storyline of its own above the others, a clip at half speed, one backwards, sound that begins before its picture, a compound clip, a recording with two
 * cameras, a synchronized clip, an audition and markers.
 */
export const FINALCUT = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE fcpxml>

<fcpxml version="1.10">
    <resources>
        <format id="r1" name="FFVideoFormat1080p2997" frameDuration="1001/30000s" width="1920" height="1080" colorSpace="1-1-1 (Rec. 709)"/>
        <asset id="r2" name="Interview" uid="0A1B2C3D4E5F" start="107999892/30000s" duration="1801800/30000s" hasVideo="1" format="r1" hasAudio="1" videoSources="1" audioSources="1" audioChannels="2" audioRate="48000">
            <media-rep kind="original-media" sig="0A1B2C3D4E5F" src="file:///Volumes/Work%20Disk/Interview.mov"><bookmark>Ym9va21hcms=</bookmark></media-rep>
            <metadata><md key="com.apple.proapps.studio.reel" value="A001"/></metadata>
        </asset>
        <asset id="r3" name="Product" start="0s" duration="0s" hasVideo="1" format="r4" videoSources="1"><media-rep kind="original-media" src="file:///Volumes/Work%20Disk/Product.png"/></asset>
        <format id="r4" name="FFVideoFormatRateUndefined" width="1000" height="1000"/>
        <asset id="r5" name="Bed" start="0s" duration="60s" hasAudio="1" audioSources="1" audioChannels="2" audioRate="48000"><media-rep kind="original-media" src="file:///Volumes/Work%20Disk/Bed.wav"/></asset>
        <effect id="r6" name="Basic Title" uid=".../Titles.localized/Bumper:Opener.localized/Basic Title.localized/Basic Title.moti"/>
        <effect id="r7" name="Cross Dissolve" uid="FxPlug:4731E73A-8DAC-4113-9A30-AE85B1761265"/>
        <effect id="r8" name="Gaussian" uid="FFGaussianBlur"/>
        <effect id="r9" name="Custom" uid=".../Generators.localized/Solids.localized/Custom.localized/Custom.motn"/>
        <media id="r10" name="Opener"><sequence format="r1" duration="90090/30000s" tcStart="0s" tcFormat="NDF" audioLayout="stereo" audioRate="48k"><spine><video ref="r9" offset="0s" name="Custom" start="0s" duration="90090/30000s"><param name="Color" key="9999/1/1" value="1 0.4 0"/></video></spine></sequence></media>
        <media id="r11" name="Two cameras"><multicam format="r1" tcStart="0s" tcFormat="NDF"><mc-angle name="Wide" angleID="aaa"><asset-clip ref="r2" offset="0s" name="Interview" duration="1801800/30000s"/></mc-angle><mc-angle name="Close" angleID="bbb"><gap name="Gap" offset="0s" duration="30030/30000s"/><asset-clip ref="r12" offset="30030/30000s" name="Close" duration="900900/30000s"/></mc-angle></multicam></media>
        <asset id="r12" name="Close" start="0s" duration="900900/30000s" hasVideo="1" hasAudio="1" format="r1"><media-rep kind="original-media" src="file:///Volumes/Work%20Disk/Close.mov"/></asset>
    </resources>
    <library location="file:///Volumes/Work%20Disk/Work.fcpbundle/">
        <event name="Launch" uid="E1">
            <asset-clip ref="r2" name="A clip of the event that is on no timeline" duration="1801800/30000s"/>
            <project name="Launch cut" uid="P1" modDate="2026-11-03 10:00:00 +0100">
                <sequence format="r1" duration="1201200/30000s" tcStart="0s" tcFormat="DF" audioLayout="stereo" audioRate="48k">
                    <spine>
                        <asset-clip ref="r2" offset="0s" name="Interview" start="108299892/30000s" duration="150150/30000s" tcFormat="DF" audioRole="dialogue">
                            <adjust-crop mode="trim"><trim-rect left="10" right="17.7778"/></adjust-crop>
                            <adjust-transform position="17.7778 -10" scale="0.5 0.5" rotation="12"/>
                            <adjust-blend amount="0.8" mode="screen"/>
                            <adjust-volume amount="-6dB"><param name="amount"><fadeIn type="easeIn" duration="15015/30000s"/></param></adjust-volume>
                            <video ref="r3" lane="1" offset="108329922/30000s" name="Product" start="108108000/30000s" duration="60060/30000s">
                                <adjust-transform position="0 0"><param name="position" key="1/2/3"><keyframeAnimation><keyframe time="108108000/30000s" value="-50 0" interp="ease"/><keyframe time="108138030/30000s" value="50 25"/></keyframeAnimation></param><param name="scale" key="1/2/4"><keyframeAnimation><keyframe time="108108000/30000s" value="1 1" curve="linear"/><keyframe time="108138030/30000s" value="2 2"/></keyframeAnimation></param></adjust-transform>
                            </video>
                            <title ref="r6" lane="2" offset="108329922/30000s" name="Learn it in a day - Basic Title" start="108108000/30000s" duration="90090/30000s">
                                <param name="Position" key="9999/999166631/999166633/1/100/101" value="0 -270"/>
                                <text><text-style ref="ts1">Learn it </text-style><text-style ref="ts2">in a day</text-style></text>
                                <text-style-def id="ts1"><text-style font="Helvetica Neue" fontSize="96" fontFace="Bold" fontColor="1 0.8 0 1" bold="1" alignment="center" strokeColor="0 0 0 1" strokeWidth="-3"/></text-style-def>
                                <text-style-def id="ts2"><text-style font="Helvetica Neue" fontSize="64" fontFace="Regular" fontColor="1 1 1 1" alignment="center"/></text-style-def>
                            </title>
                            <asset-clip ref="r5" lane="-1" offset="108299892/30000s" name="Bed" duration="1201200/30000s" audioRole="music.music-1"><adjust-volume amount="-12dB"/></asset-clip>
                            <marker start="108359952/30000s" duration="1001/30000s" value="Offer starts"/>
                            <marker start="108389982/30000s" duration="1001/30000s" value="Check the price" completed="0"/>
                            <chapter-marker start="108299892/30000s" duration="1001/30000s" value="Beginning" posterOffset="11/30s"/>
                            <filter-video ref="r8" name="Gaussian"><param name="Amount" key="1" value="5"/></filter-video>
                        </asset-clip>
                        <transition name="Cross Dissolve" offset="135135/30000s" duration="30030/30000s"><filter-video ref="r7" name="Cross Dissolve"/></transition>
                        <asset-clip ref="r2" offset="150150/30000s" name="Slow" start="600600/30000s" duration="120120/30000s" tcFormat="DF" audioRole="dialogue">
                            <timeMap><timept time="0s" value="107999892/30000s" interp="smooth2"/><timept time="3603600/30000s" value="109801692/30000s" interp="smooth2"/></timeMap>
                        </asset-clip>
                        <gap name="Gap" offset="270270/30000s" start="107892000/30000s" duration="30030/30000s">
                            <spine lane="1" offset="107892000/30000s"><asset-clip ref="r2" name="Up one" start="107999892/30000s" duration="15015/30000s" srcEnable="video"/><asset-clip ref="r2" offset="15015/30000s" name="Up two" start="108999891/30000s" duration="15015/30000s" srcEnable="video"/></spine>
                        </gap>
                        <asset-clip ref="r2" offset="300300/30000s" name="Early sound" start="108449982/30000s" duration="90090/30000s" audioStart="108434967/30000s" audioDuration="105105/30000s" audioRole="dialogue"/>
                        <ref-clip ref="r10" offset="390390/30000s" name="Opener" start="30030/30000s" duration="60060/30000s"/>
                        <mc-clip ref="r11" offset="450450/30000s" name="Two cameras" start="300300/30000s" duration="90090/30000s"><mc-source angleID="bbb" srcEnable="video"/><mc-source angleID="aaa" srcEnable="audio"/></mc-clip>
                        <sync-clip offset="540540/30000s" name="Synchronized" start="0s" duration="90090/30000s" tcFormat="NDF">
                            <spine><asset-clip ref="r12" offset="0s" name="Close" start="60060/30000s" duration="300300/30000s"/></spine>
                            <asset-clip ref="r5" lane="-1" offset="0s" name="Bed" start="150150/30000s" duration="300300/30000s" audioRole="dialogue.recorder"/>
                            <sync-source sourceID="storyline"><audio-role-source role="dialogue.dialogue-1" active="0"/></sync-source>
                        </sync-clip>
                        <audition offset="630630/30000s">
                            <asset-clip ref="r12" name="Take two" start="0s" duration="60060/30000s" audioRole="dialogue"/>
                            <asset-clip ref="r2" name="Take one" start="107999892/30000s" duration="60060/30000s" audioRole="dialogue"/>
                        </audition>
                        <asset-clip ref="r2" offset="690690/30000s" name="Backwards" start="300300/30000s" duration="60060/30000s" srcEnable="video">
                            <timeMap><timept time="0s" value="109801692/30000s" interp="linear"/><timept time="1801800/30000s" value="107999892/30000s" interp="linear"/></timeMap>
                        </asset-clip>
                    </spine>
                </sequence>
            </project>
        </event>
    </library>
</fcpxml>
`;

/** As DaVinci Resolve writes FCPXML: the address on the asset itself, a timeline that begins at one o'clock, offsets counted from there. */
export const RESOLVE_FCPXML = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE fcpxml>
<fcpxml version="1.9">
    <resources>
        <format id="r0" width="1080" name="FFVideoFormatRateUndefined" height="1920" frameDuration="1/25s"/>
        <format id="r1" width="1920" name="FFVideoFormat1080p25" height="1080" frameDuration="1/25s"/>
        <asset hasAudio="1" audioSources="1" format="r1" duration="40/1s" audioChannels="2" name="B002.mov" id="r2" hasVideo="1" start="36000/1s" src="file:///D:/Dreh/B002.mov"/>
    </resources>
    <library>
        <event name="Timeline 7 (Resolve)">
            <project name="Timeline 7 (Resolve)">
                <sequence format="r0" duration="8/1s" tcStart="3600/1s" tcFormat="NDF">
                    <spine>
                        <asset-clip format="r1" offset="3600/1s" duration="4/1s" name="B002.mov" enabled="1" ref="r2" start="36002/1s" tcFormat="NDF"><adjust-conform type="fill"/><adjust-transform position="0 0" anchor="0 0" scale="1 1"/></asset-clip>
                        <gap offset="3604/1s" duration="2/1s" name="Gap" start="3600/1s"/>
                        <asset-clip format="r1" offset="3606/1s" duration="2/1s" name="B002.mov" enabled="0" ref="r2" start="36020/1s" tcFormat="NDF"><adjust-conform type="fit"/></asset-clip>
                    </spine>
                </sequence>
            </project>
        </event>
    </library>
</fcpxml>
`;

const time = (value: number, rate = 24): string => `{"OTIO_SCHEMA": "RationalTime.1", "rate": ${rate.toFixed(1)}, "value": ${value.toFixed(1)}}`;
const range = (start: number, duration: number, rate = 24): string => `{"OTIO_SCHEMA": "TimeRange.1", "duration": ${time(duration, rate)}, "start_time": ${time(start, rate)}}`;
const resolved = (link: number): string => `{"Resolve_OTIO": {"Link Group ID": ${link}}}`;

/**
 * As DaVinci Resolve writes OpenTimelineIO: it begins at one o'clock, every clip names its file with the timecode it starts with, pictures and sounds are
 * linked by a number, and what is set for a clip lies in effects that only Resolve understands.
 */
export const RESOLVE_OTIO = `{
    "OTIO_SCHEMA": "Timeline.1",
    "metadata": {"Resolve_OTIO": {"Resolve OTIO Meta Version": "1.0"}},
    "name": "Cut 3",
    "global_start_time": ${time(86400)},
    "tracks": {
        "OTIO_SCHEMA": "Stack.1", "metadata": {}, "name": "", "source_range": null, "effects": [], "enabled": true,
        "markers": [{"OTIO_SCHEMA": "Marker.2", "metadata": {}, "name": "Price", "color": "GREEN", "marked_range": ${range(48, 1)}, "comment": "in the offer"}],
        "children": [
            {
                "OTIO_SCHEMA": "Track.1", "metadata": {"Resolve_OTIO": {"Locked": false}}, "name": "Video 1", "source_range": null, "effects": [], "markers": [], "enabled": true, "kind": "Video",
                "children": [
                    {
                        "OTIO_SCHEMA": "Clip.2", "metadata": ${resolved(1)}, "name": "C001.mov", "source_range": ${range(864120, 96)},
                        "effects": [
                            {"OTIO_SCHEMA": "Effect.1", "metadata": {"Resolve_OTIO": {"Effect Name": "Transform", "Enabled": true, "Name": "Transform", "Parameters": [], "Type": 2}}, "name": "", "effect_name": "Resolve Effect"},
                            {"OTIO_SCHEMA": "LinearTimeWarp.1", "metadata": {}, "name": "", "effect_name": "LinearTimeWarp", "time_scalar": 0.5}
                        ],
                        "markers": [{"OTIO_SCHEMA": "Marker.2", "metadata": {}, "name": "Smile", "color": "RED", "marked_range": ${range(864144, 1)}}], "enabled": true,
                        "media_references": {"DEFAULT_MEDIA": {"OTIO_SCHEMA": "ExternalReference.1", "metadata": {}, "name": "C001.mov", "available_range": ${range(864000, 2400)}, "available_image_bounds": null, "target_url": "/Volumes/Work Disk/C001.mov"}},
                        "active_media_reference_key": "DEFAULT_MEDIA"
                    },
                    {"OTIO_SCHEMA": "Transition.1", "metadata": {"Resolve_OTIO": {"Transition Type": "Cross Dissolve"}}, "name": "Cross Dissolve", "in_offset": ${time(12)}, "out_offset": ${time(12)}, "transition_type": "SMPTE_Dissolve"},
                    {
                        "OTIO_SCHEMA": "Clip.2", "metadata": ${resolved(2)}, "name": "C001.mov", "source_range": ${range(865000, 48)}, "effects": [], "markers": [], "enabled": true,
                        "media_references": {"DEFAULT_MEDIA": {"OTIO_SCHEMA": "ExternalReference.1", "metadata": {}, "name": "C001.mov", "available_range": ${range(864000, 2400)}, "available_image_bounds": null, "target_url": "/Volumes/Work Disk/C001.mov"}},
                        "active_media_reference_key": "DEFAULT_MEDIA"
                    },
                    {"OTIO_SCHEMA": "Gap.1", "metadata": {}, "name": "", "source_range": ${range(0, 24)}, "effects": [], "markers": [], "enabled": true},
                    {
                        "OTIO_SCHEMA": "Clip.2", "metadata": ${resolved(3)}, "name": "Card.png", "source_range": ${range(0, 72)}, "effects": [], "markers": [], "enabled": false,
                        "media_references": {"DEFAULT_MEDIA": {"OTIO_SCHEMA": "ExternalReference.1", "metadata": {}, "name": "Card.png", "available_range": ${range(0, 1)}, "available_image_bounds": null, "target_url": "/Volumes/Work Disk/Card.png"}},
                        "active_media_reference_key": "DEFAULT_MEDIA"
                    }
                ]
            },
            {
                "OTIO_SCHEMA": "Track.1", "metadata": {}, "name": "Subtitle 1", "source_range": null, "effects": [], "markers": [], "enabled": true, "kind": "Subtitle", "children": []
            },
            {
                "OTIO_SCHEMA": "Track.1", "metadata": {"Resolve_OTIO": {"Audio Type": "Stereo", "Locked": false}}, "name": "Audio 1", "source_range": null, "effects": [], "markers": [], "enabled": true, "kind": "Audio",
                "children": [
                    {
                        "OTIO_SCHEMA": "Clip.2", "metadata": ${resolved(1)}, "name": "C001.mov", "source_range": ${range(864120, 96)}, "effects": [{"OTIO_SCHEMA": "LinearTimeWarp.1", "metadata": {}, "name": "", "effect_name": "LinearTimeWarp", "time_scalar": 0.5}], "markers": [], "enabled": true,
                        "media_references": {"DEFAULT_MEDIA": {"OTIO_SCHEMA": "ExternalReference.1", "metadata": {}, "name": "C001.mov", "available_range": ${range(864000, 2400)}, "available_image_bounds": null, "target_url": "/Volumes/Work Disk/C001.mov"}},
                        "active_media_reference_key": "DEFAULT_MEDIA"
                    }
                ]
            }
        ]
    }
}`;

/** As other tools write it, with older schemas: a clip that only knows its reel, one without a file, a nested stack, a frozen picture and bars. */
export const PLAIN_OTIO = `{
    "OTIO_SCHEMA": "SerializableCollection.1", "metadata": {}, "name": "all", "children": [{
        "OTIO_SCHEMA": "Timeline.1", "metadata": {}, "name": "Story", "global_start_time": null,
        "tracks": {"OTIO_SCHEMA": "Stack.1", "children": [
            {"OTIO_SCHEMA": "Track.1", "kind": "Video", "name": "V", "children": [
                {"OTIO_SCHEMA": "Clip.1", "name": "shot 1", "source_range": ${range(90000, 50, 25)}, "media_reference": {"OTIO_SCHEMA": "ExternalReference.1", "target_url": "file:///srv/footage/shot%201.mxf", "available_range": null}},
                {"OTIO_SCHEMA": "Clip.1", "name": "shot 2", "source_range": ${range(0, 25, 25)}, "effects": [{"OTIO_SCHEMA": "FreezeFrame.1", "effect_name": "FreezeFrame", "name": "", "time_scalar": 0}], "media_reference": {"OTIO_SCHEMA": "MissingReference.1", "name": null}},
                {"OTIO_SCHEMA": "Stack.1", "name": "Split screen", "source_range": ${range(5, 20, 25)}, "children": [
                    {"OTIO_SCHEMA": "Track.1", "kind": "Video", "children": [{"OTIO_SCHEMA": "Clip.1", "name": "left", "source_range": ${range(0, 30, 25)}, "media_reference": {"OTIO_SCHEMA": "ExternalReference.1", "target_url": "left.mov"}}]},
                    {"OTIO_SCHEMA": "Clip.1", "name": "right", "source_range": ${range(0, 30, 25)}, "media_reference": {"OTIO_SCHEMA": "ExternalReference.1", "target_url": "right.mov"}}
                ]},
                {"OTIO_SCHEMA": "Clip.1", "name": "bars", "source_range": ${range(0, 25, 25)}, "media_reference": {"OTIO_SCHEMA": "GeneratorReference.1", "generator_kind": "SMPTEBars", "parameters": {}}},
                {"OTIO_SCHEMA": "Clip.1", "name": "back", "source_range": ${range(100, 25, 25)}, "effects": [{"OTIO_SCHEMA": "LinearTimeWarp.1", "effect_name": "LinearTimeWarp", "name": "", "time_scalar": -1}], "media_reference": {"OTIO_SCHEMA": "ExternalReference.1", "target_url": "left.mov"}}
            ]},
            {"OTIO_SCHEMA": "Track.1", "kind": "Audio", "name": "A", "children": [
                {"OTIO_SCHEMA": "Transition.1", "transition_type": "SMPTE_Dissolve", "in_offset": ${time(0, 25)}, "out_offset": ${time(10, 25)}},
                {"OTIO_SCHEMA": "Clip.1", "name": "voice", "source_range": {"OTIO_SCHEMA": "TimeRange.1", "start_time": ${time(24000, 48000)}, "duration": ${time(96000, 48000)}}, "media_reference": {"OTIO_SCHEMA": "ExternalReference.1", "target_url": "voice.wav"}},
                {"OTIO_SCHEMA": "Transition.1", "transition_type": "SMPTE_Dissolve", "in_offset": ${time(5, 25)}, "out_offset": ${time(0, 25)}}
            ]}
        ]}
    }]
}`;

/** As Premiere and Resolve write an EDL: drop frame from one o'clock, a dissolve with both names, a clip at half speed, picture and sound in one line, markers. */
export const EDL = `TITLE: Launch cut v2
FCM: DROP FRAME

001  A001C003 V     C        10:00:10;00 10:00:15;00 01:00:00;00 01:00:05;00
* FROM CLIP NAME: Interview wide.mov
* LOC: 01:00:02;00 RED     Offer starts
* ASC_SOP (1.1 1 1)(0 0 0)(1 1 1)
* ASC_SAT 0.9

002  A001C003 V     C        10:00:15;00 10:00:15;00 01:00:05;00 01:00:05;00
002  A002C001 V     D    030 00:01:00;02 00:01:04;02 01:00:05;00 01:00:09;00
* FROM CLIP NAME: Interview wide.mov
* TO CLIP NAME: Product close.mov

003  A002C001 V     C        00:02:00;04 00:02:01;04 01:00:09;00 01:00:11;00
M2   A002C001       015.0                00:02:00;04
* FROM CLIP NAME: Product close.mov

004  BL       V     C        00:00:00;00 00:00:01;00 01:00:11;00 01:00:12;00

005  AX       B     C        00:00:00;00 00:00:03;00 01:00:12;00 01:00:15;00
* FROM CLIP NAME: Outro.mov
* SOURCE FILE: /Volumes/Work Disk/Outro.mov

006  A001C003 AA    C        10:00:10;00 10:00:15;00 01:00:00;00 01:00:05;00
* FROM CLIP NAME: Interview wide.mov
* AUDIO LEVEL AT 00:00:00;00 IS -6.00 DB  (REEL A001C003 A1)

007  001      V     C        01:00:14;00 01:00:14;01 01:00:14;00 01:00:14;01
 |C:ResolveColorBlue |M:Check the logo |D:1
`;
